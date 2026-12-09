import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';

describe('Nexora Core Workflows & Cross-Workspace Isolation (e2e)', () => {
  let app: INestApplication;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('Executes full project, independent task, daily update, review, dependency, file & isolation flow', async () => {
    // 1. Manager & Employee sign in
    const mgrAgent = request.agent(app.getHttpServer());
    const mgrLogin = await mgrAgent
      .post('/api/v1/auth/login')
      .send({ email: 'manager@nexora.local', password: 'NexoraManager!2026' })
      .expect(200);
    const mgrCsrf = mgrLogin.body.csrfToken;

    const empAgent = request.agent(app.getHttpServer());
    const empLogin = await empAgent
      .post('/api/v1/auth/login')
      .send({ email: 'elena@nexora.local', password: 'NexoraUser!2026' })
      .expect(200);
    const empCsrf = empLogin.body.csrfToken;
    const empId = empLogin.body.user.id;

    // 2. Manager creates Project + Milestone
    const projectRes = await mgrAgent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        name: `E2E Project ${Date.now()}`,
        description: 'Automated workflow verification project',
        memberIds: [empId],
      })
      .expect(201);
    const projectId = projectRes.body.id;

    const milestoneRes = await mgrAgent
      .post(`/api/v1/projects/${projectId}/milestones`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ name: 'Milestone Alpha' })
      .expect(201);
    const milestoneId = milestoneRes.body.id;

    // 3. Reject milestone on independent task
    await mgrAgent
      .post('/api/v1/tasks')
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        title: 'Invalid milestone link',
        milestoneId,
      })
      .expect(400);

    // 4. Create prerequisite project task & dependent project task
    const prereqTask = await mgrAgent
      .post('/api/v1/tasks')
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        title: 'Prerequisite Schema Setup',
        projectId,
        milestoneId,
        assignedToId: empId,
        priority: 'HIGH',
      })
      .expect(201);

    const projectTask = await mgrAgent
      .post('/api/v1/tasks')
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        title: 'Dependent Integration Task',
        projectId,
        milestoneId,
        assignedToId: empId,
        priority: 'URGENT',
      })
      .expect(201);

    // 5. Add BLOCKS dependency & verify cannot mark DONE while prerequisite open
    await mgrAgent
      .post(`/api/v1/tasks/${projectTask.body.id}/dependencies`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ dependsOnTaskId: prereqTask.body.id, dependencyType: 'BLOCKS' })
      .expect(201);

    await empAgent
      .patch(`/api/v1/tasks/${projectTask.body.id}/status`)
      .set('X-CSRF-Token', empCsrf)
      .send({ status: 'DONE' })
      .expect(400);

    // 6. Create Independent Task (projectId = null)
    const indTask = await mgrAgent
      .post('/api/v1/tasks')
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        title: 'Standalone Compliance Check',
        assignedToId: empId,
        priority: 'MEDIUM',
      })
      .expect(201);
    expect(indTask.body.taskType).toBe('INDEPENDENT');
    expect(indTask.body.projectId).toBeNull();

    // 7. Employee submits Daily Work Update on existing independent task
    const updateRes = await empAgent
      .post(`/api/v1/tasks/${indTask.body.id}/updates`)
      .set('X-CSRF-Token', empCsrf)
      .send({
        progress: 60,
        workCompleted: 'Reviewed 6 of 10 vendor policies.',
        remainingWork: 'Complete final 4 policy checks tomorrow.',
      })
      .expect(201);

    // Task progress synced to 60% and status moved to IN_PROGRESS
    const updatedTask = await empAgent
      .get(`/api/v1/tasks/${indTask.body.id}`)
      .expect(200);
    expect(updatedTask.body.progress).toBe(60);
    expect(updatedTask.body.status).toBe('IN_PROGRESS');

    // 8. Employee cannot review own daily update (403)
    await empAgent
      .patch(`/api/v1/updates/${updateRes.body.id}/review`)
      .set('X-CSRF-Token', empCsrf)
      .send({ reviewStatus: 'ACKNOWLEDGED' })
      .expect(403);

    // 9. Manager acknowledges daily update -> Employee receives notification
    const reviewed = await mgrAgent
      .patch(`/api/v1/updates/${updateRes.body.id}/review`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        reviewStatus: 'ACKNOWLEDGED',
        reviewNote: 'Solid progress.',
      })
      .expect(200);
    expect(reviewed.body.reviewStatus).toBe('ACKNOWLEDGED');

    // 10. Comments & File Attachment upload/download + disallowed MIME check
    await empAgent
      .post(`/api/v1/tasks/${indTask.body.id}/comments`)
      .set('X-CSRF-Token', empCsrf)
      .send({ body: '@devon Ready for second pass tomorrow.' })
      .expect(201);

    await empAgent
      .post('/api/v1/attachments/upload')
      .set('X-CSRF-Token', empCsrf)
      .field('taskId', indTask.body.id)
      .attach('file', Buffer.from('malicious'), {
        filename: 'bad.exe',
        contentType: 'application/x-msdownload',
      })
      .expect(400);

    const uploadRes = await empAgent
      .post('/api/v1/attachments/upload')
      .set('X-CSRF-Token', empCsrf)
      .field('taskId', indTask.body.id)
      .attach('file', Buffer.from('Nexora status evidence\n'), {
        filename: 'evidence.txt',
        contentType: 'text/plain',
      })
      .expect(201);

    const dlRes = await mgrAgent
      .get(`/api/v1/attachments/${uploadRes.body.id}/download`)
      .expect(200);
    expect(dlRes.text).toContain('Nexora status evidence');

    // 11. Reports & CSV export
    const overview = await mgrAgent.get('/api/v1/reports/overview').expect(200);
    expect(overview.body.kpis.totalTasks).toBeGreaterThan(0);

    const csvRes = await mgrAgent.get('/api/v1/reports/export.csv').expect(200);
    expect(csvRes.text).toContain('Standalone Compliance Check');

    // 12. Cross-workspace isolation: newly registered Workspace B cannot read Workspace A project/task
    const wsBAgent = request.agent(app.getHttpServer());
    await wsBAgent
      .post('/api/v1/auth/register')
      .send({
        name: 'Isolated Admin',
        email: `iso.${Date.now()}@other.local`,
        password: 'StrongPassword!2026',
        workspaceName: 'Other Org',
      })
      .expect(201);

    await wsBAgent.get(`/api/v1/projects/${projectId}`).expect(404);
    await wsBAgent.get(`/api/v1/tasks/${indTask.body.id}`).expect(404);
    await wsBAgent
      .get(`/api/v1/attachments/${uploadRes.body.id}/download`)
      .expect(404);
  });
});
