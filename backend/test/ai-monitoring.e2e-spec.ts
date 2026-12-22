import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';
import { PrismaService } from '../src/prisma/prisma.service';
import { AiMonitoringScheduler } from '../src/modules/ai-monitoring/ai-monitoring.scheduler';

describe('AI Monitoring Agent — Full Integration & Permissions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let scheduler: AiMonitoringScheduler;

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
    prisma = app.get(PrismaService);
    scheduler = app.get(AiMonitoringScheduler);
  });

  afterAll(async () => {
    await app.close();
  });

  it('Monitors project/independent tasks, daily updates, overdue items; generates Daily/Weekly/Monthly reports; enforces read-only invariant & RBAC', async () => {
    // 1. Unauthenticated request -> 401
    await request(app.getHttpServer()).get('/api/v1/ai-monitoring/status').expect(401);

    // 2. Sign in Admin, Manager, Employee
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

    // 3. Employee denied by default on AI monitoring endpoints
    await empAgent.get('/api/v1/ai-monitoring/status').expect(403);
    await empAgent.get('/api/v1/ai-monitoring/reports').expect(403);
    await empAgent
      .post('/api/v1/ai-monitoring/reports/generate')
      .set('X-CSRF-Token', empCsrf)
      .send({ reportType: 'DAILY' })
      .expect(403);

    // 4. Manager cannot edit monitoring schedule settings (ADMIN-only)
    await mgrAgent
      .patch('/api/v1/ai-monitoring/settings')
      .set('X-CSRF-Token', mgrCsrf)
      .send({ enabled: false })
      .expect(403);

    // 5. Snapshot tasks before AI monitoring to prove read-only invariant
    const tasksBefore = await prisma.task.findMany({
      where: { workspaceId: adminLogin.body.user.workspaceId },
      select: { id: true, assignedToId: true, dueDate: true, status: true, progress: true },
      orderBy: { id: 'asc' },
    });

    // 6. Admin generates Daily, Weekly, and Monthly reports
    const dailyRes = await adminAgent
      .post('/api/v1/ai-monitoring/reports/generate')
      .set('X-CSRF-Token', adminCsrf)
      .send({ reportType: 'DAILY' })
      .expect(201);
    expect(dailyRes.body.reportType).toBe('DAILY');
    expect(dailyRes.body.content.metrics.projectTasksCount).toBeGreaterThan(0);
    expect(dailyRes.body.content.metrics.independentTasksCount).toBeGreaterThan(0);
    expect(dailyRes.body.content.metrics.overdueCount).toBeGreaterThan(0);

    const weeklyRes = await adminAgent
      .post('/api/v1/ai-monitoring/reports/generate')
      .set('X-CSRF-Token', adminCsrf)
      .send({ reportType: 'WEEKLY' })
      .expect(201);
    expect(weeklyRes.body.reportType).toBe('WEEKLY');

    const monthlyRes = await adminAgent
      .post('/api/v1/ai-monitoring/reports/generate')
      .set('X-CSRF-Token', adminCsrf)
      .send({ reportType: 'MONTHLY' })
      .expect(201);
    expect(monthlyRes.body.reportType).toBe('MONTHLY');

    // Verify AI monitoring did NOT modify any task assignments, deadlines, statuses, or progress
    const tasksAfter = await prisma.task.findMany({
      where: { workspaceId: adminLogin.body.user.workspaceId },
      select: { id: true, assignedToId: true, dueDate: true, status: true, progress: true },
      orderBy: { id: 'asc' },
    });
    expect(tasksAfter).toEqual(tasksBefore);

    // 7. Manager cannot read Admin's private MANUAL report (403)
    await mgrAgent
      .get(`/api/v1/ai-monitoring/reports/${dailyRes.body.id}`)
      .expect(403);

    // Manager CAN generate a scoped manual report and read it
    const mgrReport = await mgrAgent
      .post('/api/v1/ai-monitoring/reports/generate')
      .set('X-CSRF-Token', mgrCsrf)
      .send({ reportType: 'DAILY' })
      .expect(201);
    expect(mgrReport.body.content.meta.scope).toBe('SCOPED');

    // 8. Admin updates schedule settings & tests scheduled run + employee sanitized view
    const nowUtcHour = new Date().getUTCHours();
    await adminAgent
      .patch('/api/v1/ai-monitoring/settings')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        enabled: true,
        dailyEnabled: true,
        dailyHourUtc: nowUtcHour,
        employeeCanView: true,
      })
      .expect(200);

    await scheduler.handleScheduledReports();

    // Employee can now view sanitized scheduled summary reports (no confidential risks/recommendations)
    const empReports = await empAgent
      .get('/api/v1/ai-monitoring/reports')
      .expect(200);
    expect(empReports.body.length).toBeGreaterThan(0);
    expect(empReports.body[0].triggerSource).toBe('SCHEDULED');
    expect(empReports.body[0].content.analysis.recommendations).toEqual([]);
    expect(empReports.body[0].content.analysis.risksAndAttention).toEqual([]);

    // Reset employeeCanView back to default false
    await adminAgent
      .patch('/api/v1/ai-monitoring/settings')
      .set('X-CSRF-Token', adminCsrf)
      .send({ employeeCanView: false, dailyHourUtc: 18 })
      .expect(200);

    // 9. Empty workspace handling + Cross-workspace isolation
    const emptyAgent = request.agent(app.getHttpServer());
    const emptyReg = await emptyAgent
      .post('/api/v1/auth/register')
      .send({
        name: 'Empty Org Admin',
        email: `empty.ai.${Date.now()}@nexora.local`,
        password: 'StrongPassword!2026',
        workspaceName: 'Empty AI Test Org',
      })
      .expect(201);
    const emptyCsrf = emptyReg.body.csrfToken;

    const emptyReport = await emptyAgent
      .post('/api/v1/ai-monitoring/reports/generate')
      .set('X-CSRF-Token', emptyCsrf)
      .send({ reportType: 'DAILY' })
      .expect(201);
    expect(emptyReport.body.content.metrics.totalTasks).toBe(0);
    expect(emptyReport.body.summaryText).toContain('No active projects, tasks, or daily work updates');

    // Cross-workspace isolation: Empty Org Admin cannot access Nexora Core report -> 404
    await emptyAgent
      .get(`/api/v1/ai-monitoring/reports/${dailyRes.body.id}`)
      .expect(404);
  });
});
