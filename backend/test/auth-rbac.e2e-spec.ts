import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';

describe('Phase 1 — Auth, Sessions, CSRF & RBAC (e2e)', () => {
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

  it('GET /api/v1/health succeeds publicly and verifies DB', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('GET /api/v1/auth/me rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  it('Enforces RBAC and CSRF on workspace user management and invite flow', async () => {
    // 1. Employee login
    const empAgent = request.agent(app.getHttpServer());
    const empLogin = await empAgent
      .post('/api/v1/auth/login')
      .send({ email: 'elena@nexora.local', password: 'NexoraUser!2026' })
      .expect(200);

    expect(empLogin.body.user.role).toBe('EMPLOYEE');
    const empCsrf = empLogin.body.csrfToken;

    // 2. Cookie mutation without CSRF fails with 403
    await empAgent
      .patch('/api/v1/auth/profile')
      .send({ jobTitle: 'Staff Engineer' })
      .expect(403);

    // 3. Employee cannot invite users (RBAC 403 even with valid CSRF)
    await empAgent
      .post('/api/v1/users/invite')
      .set('X-CSRF-Token', empCsrf)
      .send({ email: 'unauthorized@nexora.local', role: 'EMPLOYEE' })
      .expect(403);

    // 4. Admin login & invite flow
    const adminAgent = request.agent(app.getHttpServer());
    const adminLogin = await adminAgent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@nexora.local', password: 'NexoraAdmin!2026' })
      .expect(200);
    const adminCsrf = adminLogin.body.csrfToken;

    const uniqueEmail = `e2e.${Date.now()}@nexora.local`;
    const inviteRes = await adminAgent
      .post('/api/v1/users/invite')
      .set('X-CSRF-Token', adminCsrf)
      .send({ email: uniqueEmail, name: 'E2E Tester', role: 'EMPLOYEE' })
      .expect(201);

    expect(inviteRes.body.inviteToken).toBeDefined();

    // 5. Accept invite
    const invitedAgent = request.agent(app.getHttpServer());
    const acceptRes = await invitedAgent
      .post('/api/v1/auth/accept-invite')
      .send({
        token: inviteRes.body.inviteToken,
        name: 'E2E Tester',
        password: 'StrongPassword!2026',
      })
      .expect(200);

    const newUserId = acceptRes.body.user.id;
    await invitedAgent.get('/api/v1/auth/me').expect(200);

    // 6. Admin deactivates invited user -> existing session immediately rejected
    await adminAgent
      .patch(`/api/v1/users/${newUserId}`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ isActive: false })
      .expect(200);

    await invitedAgent.get('/api/v1/auth/me').expect(401);

    // 7. Logout admin
    await adminAgent
      .post('/api/v1/auth/logout')
      .set('X-CSRF-Token', adminCsrf)
      .expect(200);
  });

  it('Enforces two-portal login separation (ADMIN vs EMPLOYEE) and scoped manager permissions', async () => {
    // Employee rejected on ADMIN portal
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'elena@nexora.local',
        password: 'NexoraUser!2026',
        portal: 'ADMIN',
      })
      .expect(403);

    // Manager rejected on EMPLOYEE portal
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'manager@nexora.local',
        password: 'NexoraManager!2026',
        portal: 'EMPLOYEE',
      })
      .expect(403);

    // Manager accepted on ADMIN portal, but cannot invite workspace users (ADMIN-only)
    const mgrAgent = request.agent(app.getHttpServer());
    const mgrLogin = await mgrAgent
      .post('/api/v1/auth/login')
      .send({
        email: 'manager@nexora.local',
        password: 'NexoraManager!2026',
        portal: 'ADMIN',
      })
      .expect(200);

    await mgrAgent
      .post('/api/v1/users/invite')
      .set('X-CSRF-Token', mgrLogin.body.csrfToken)
      .send({ email: 'nope@nexora.local', role: 'EMPLOYEE' })
      .expect(403);

    // Employee accepted on EMPLOYEE portal
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'elena@nexora.local',
        password: 'NexoraUser!2026',
        portal: 'EMPLOYEE',
      })
      .expect(200);
  });
});
