import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { io as ioClient } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';
import { PrismaService } from '../src/prisma/prisma.service';

describe('QA Exhaustive Suite — DB Integrity, Full REST API, Realtime & Security (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    await app.listen(0);
    const addr = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('Verifies auth flows, forgot/reset/change password, profile, invalid DTOs, 404s, and last-admin protection', async () => {
    // Missing auth -> 401
    await request(app.getHttpServer()).get('/api/v1/projects').expect(401);
    await request(app.getHttpServer()).get('/api/v1/tasks').expect(401);
    await request(app.getHttpServer()).get('/api/v1/notifications').expect(401);
    await request(app.getHttpServer()).get('/api/v1/reports/overview').expect(401);

    // Invalid login -> 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@nexora.local', password: 'WrongPassword!' })
      .expect(401);

    // Non-whitelisted DTO field -> 400
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@nexora.local',
        password: 'NexoraAdmin!2026',
        injectedRole: 'SUPERADMIN',
      })
      .expect(400);

    // Register isolated org -> test forgot/reset/change password & last-admin guard
    const isoEmail = `qa.org.${Date.now()}@nexora.local`;
    const orgAgent = request.agent(app.getHttpServer());
    const reg = await orgAgent
      .post('/api/v1/auth/register')
      .send({
        name: 'QA Org Admin',
        email: isoEmail,
        password: 'InitialPassword!2026',
        workspaceName: 'QA Isolated Org',
      })
      .expect(201);

    const orgAdminId = reg.body.user.id;
    let orgCsrf = reg.body.csrfToken;

    // Cannot demote or deactivate sole Admin
    await orgAgent
      .patch(`/api/v1/users/${orgAdminId}`)
      .set('X-CSRF-Token', orgCsrf)
      .send({ role: 'EMPLOYEE' })
      .expect(400);

    await orgAgent
      .patch(`/api/v1/users/${orgAdminId}`)
      .set('X-CSRF-Token', orgCsrf)
      .send({ isActive: false })
      .expect(400);

    // Duplicate invite/existing member -> 409
    await orgAgent
      .post('/api/v1/users/invite')
      .set('X-CSRF-Token', orgCsrf)
      .send({ email: isoEmail, role: 'EMPLOYEE' })
      .expect(409);

    // Forgot + Reset password flow
    const fp = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: isoEmail })
      .expect(200);
    expect(fp.body.resetToken).toBeDefined();

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: fp.body.resetToken, newPassword: 'RotatedPassword!2026' })
      .expect(200);

    // Old session invalidated by password reset -> 401
    await orgAgent.get('/api/v1/auth/me').expect(401);

    // Sign in with rotated password and change password
    const reLogin = await orgAgent
      .post('/api/v1/auth/login')
      .send({
        email: isoEmail,
        password: 'RotatedPassword!2026',
        portal: 'ADMIN',
      })
      .expect(200);
    orgCsrf = reLogin.body.csrfToken;

    await orgAgent
      .patch('/api/v1/auth/profile')
      .set('X-CSRF-Token', orgCsrf)
      .send({ name: 'QA Org Admin Updated', jobTitle: 'QA Director' })
      .expect(200);

    await orgAgent
      .post('/api/v1/auth/change-password')
      .set('X-CSRF-Token', orgCsrf)
      .send({
        currentPassword: 'RotatedPassword!2026',
        newPassword: 'FinalPassword!2026',
      })
      .expect(200);

    // Workspace update
    await orgAgent
      .patch('/api/v1/workspaces/current')
      .set('X-CSRF-Token', orgCsrf)
      .send({ name: 'QA Isolated Org Renamed' })
      .expect(200);

    // Nonexistent record IDs -> 404
    const missingUuid = '00000000-0000-4000-8000-000000000999';
    await orgAgent.get(`/api/v1/projects/${missingUuid}`).expect(404);
    await orgAgent.get(`/api/v1/tasks/${missingUuid}`).expect(404);
  });

  it('Verifies project attachments, VIEWER upload restriction, pagination/sorting, activity log isolation, daily corrections & Socket.IO realtime', async () => {
    const adminAgent = request.agent(app.getHttpServer());
    const adminLogin = await adminAgent
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@nexora.local',
        password: 'NexoraAdmin!2026',
        portal: 'ADMIN',
      })
      .expect(200);
    const adminCsrf = adminLogin.body.csrfToken;

    const mgrAgent = request.agent(app.getHttpServer());
    const mgrLogin = await mgrAgent
      .post('/api/v1/auth/login')
      .send({
        email: 'manager@nexora.local',
        password: 'NexoraManager!2026',
        portal: 'ADMIN',
      })
      .expect(200);
    const mgrCsrf = mgrLogin.body.csrfToken;

    const empAgent = request.agent(app.getHttpServer());
    const empLogin = await empAgent
      .post('/api/v1/auth/login')
      .send({
        email: 'elena@nexora.local',
        password: 'NexoraUser!2026',
        portal: 'EMPLOYEE',
      })
      .expect(200);
    const empCsrf = empLogin.body.csrfToken;
    const empId = empLogin.body.user.id;
    const empToken = empLogin.body.token;

    // 1. Admin creates a restricted project WITHOUT Manager or Employee
    const adminProj = await adminAgent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: `Admin Private Project ${Date.now()}`,
        startDate: '2026-12-01',
        dueDate: '2026-12-30',
      })
      .expect(201);
    const adminProjId = adminProj.body.id;

    // Invalid date range on project update -> 400
    await adminAgent
      .patch(`/api/v1/projects/${adminProjId}`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ dueDate: '2026-11-01' })
      .expect(400);

    // Manager CANNOT create task inside Admin's unshared project (403)
    await mgrAgent
      .post('/api/v1/tasks')
      .set('X-CSRF-Token', mgrCsrf)
      .send({ title: 'Intrusion task', projectId: adminProjId })
      .expect(403);

    // Employee CANNOT read activity logs of unshared project (403)
    await empAgent
      .get(`/api/v1/activity-logs?entityType=PROJECT&entityId=${adminProjId}`)
      .expect(403);

    // Add Employee as VIEWER on Admin's project
    await adminAgent
      .post(`/api/v1/projects/${adminProjId}/members`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ userId: empId, projectRole: 'VIEWER' })
      .expect(201);

    // VIEWER cannot upload files to the project (403)
    await empAgent
      .post('/api/v1/attachments/upload')
      .set('X-CSRF-Token', empCsrf)
      .field('projectId', adminProjId)
      .attach('file', Buffer.from('viewer upload'), {
        filename: 'viewer.txt',
        contentType: 'text/plain',
      })
      .expect(403);

    // Admin uploads project attachment -> GET /projects/:id returns attachments!
    const projFile = await adminAgent
      .post('/api/v1/attachments/upload')
      .set('X-CSRF-Token', adminCsrf)
      .field('projectId', adminProjId)
      .attach('file', Buffer.from('project spec pdf'), {
        filename: 'spec.txt',
        contentType: 'text/plain',
      })
      .expect(201);

    const fetchedProj = await adminAgent
      .get(`/api/v1/projects/${adminProjId}`)
      .expect(200);
    expect(
      fetchedProj.body.attachments.some((a: { id: string }) => a.id === projFile.body.id),
    ).toBe(true);

    // 2. Pagination & sorting on /tasks and /projects
    const pagedTasks = await adminAgent
      .get('/api/v1/tasks?sortBy=progress&sortOrder=desc&page=1&limit=2')
      .expect(200);
    expect(Array.isArray(pagedTasks.body)).toBe(true);
    expect(pagedTasks.body.length).toBeLessThanOrEqual(2);
    if (pagedTasks.body.length === 2) {
      expect(pagedTasks.body[0].progress).toBeGreaterThanOrEqual(
        pagedTasks.body[1].progress,
      );
    }

    // 3. Real Socket.IO connection + realtime notification delivery
    const unauthSocket = ioClient(`${baseUrl}/realtime`, {
      transports: ['websocket'],
    });
    await new Promise<void>((resolve) => {
      unauthSocket.on('disconnect', () => resolve());
      setTimeout(() => resolve(), 1500);
    });
    unauthSocket.disconnect();

    const empSocket = ioClient(`${baseUrl}/realtime`, {
      auth: { token: empToken },
      transports: ['websocket'],
    });

    const receivedNotifPromise = new Promise<{ payload?: { title?: string } }>((resolve) => {
      empSocket.on('notification:new', (msg: { payload?: { title?: string } }) =>
        resolve(msg),
      );
    });

    await new Promise<void>((resolve) => {
      empSocket.on('connect', () => resolve());
    });

    // Manager creates task assigned to Employee -> triggers real Socket.IO notification
    const indTask = await mgrAgent
      .post('/api/v1/tasks')
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        title: `Realtime QA Independent ${Date.now()}`,
        assignedToId: empId,
        priority: 'HIGH',
      })
      .expect(201);

    const notif = await Promise.race([
      receivedNotifPromise,
      new Promise<null>((r) => setTimeout(() => r(null), 3000)),
    ]);
    empSocket.disconnect();
    expect(notif).not.toBeNull();

    // 4. Daily update + auditable correction -> separate rows in DB, never new tasks
    const taskCountBefore = await prisma.task.count();
    const upd1 = await empAgent
      .post(`/api/v1/tasks/${indTask.body.id}/updates`)
      .set('X-CSRF-Token', empCsrf)
      .send({
        progress: 40,
        workCompleted: 'Initial draft complete',
        remainingWork: 'Finish review section',
      })
      .expect(201);

    const corr = await empAgent
      .post(`/api/v1/updates/${upd1.body.id}/correct`)
      .set('X-CSRF-Token', empCsrf)
      .send({
        progress: 55,
        workCompleted: 'Initial draft + section 2 complete',
        remainingWork: 'Final polish',
      })
      .expect(201);
    expect(corr.body.correctionOfId).toBe(upd1.body.id);

    const taskCountAfter = await prisma.task.count();
    expect(taskCountAfter).toBe(taskCountBefore);

    // 5. Database cascade & SetNull verification
    const msRes = await adminAgent
      .post(`/api/v1/projects/${adminProjId}/milestones`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ name: 'Cascade Check Milestone' })
      .expect(201);

    const projTask = await adminAgent
      .post('/api/v1/tasks')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        title: 'Milestone Linked Task',
        projectId: adminProjId,
        milestoneId: msRes.body.id,
      })
      .expect(201);

    // Deleting milestone sets task.milestoneId = null (onDelete: SetNull)
    await adminAgent
      .delete(`/api/v1/milestones/${msRes.body.id}`)
      .set('X-CSRF-Token', adminCsrf)
      .expect(200);

    const afterMsDelete = await prisma.task.findUnique({
      where: { id: projTask.body.id },
    });
    expect(afterMsDelete?.milestoneId).toBeNull();

    // Deleting task cascades subtasks & updates
    await adminAgent
      .post(`/api/v1/tasks/${indTask.body.id}/subtasks`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ title: 'Subtask for cascade' })
      .expect(201);

    await prisma.task.delete({ where: { id: indTask.body.id } });
    const remainingUpdates = await prisma.dailyWorkUpdate.count({
      where: { taskId: indTask.body.id },
    });
    expect(remainingUpdates).toBe(0);

    // Archive Admin's test project so workspace stays tidy
    await adminAgent
      .post(`/api/v1/projects/${adminProjId}/archive`)
      .set('X-CSRF-Token', adminCsrf)
      .expect(201);
  });
});
