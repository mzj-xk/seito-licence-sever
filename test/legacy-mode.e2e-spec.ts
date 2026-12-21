import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.DB_EVENTS_ENABLED = 'false';
process.env.FCM_ENABLED = 'false';
process.env.LEGACY_MODE = 'true';

const { AppModule } = await import('./../src/app.module.js');
const { configureApp } = await import('./../src/app.setup.js');
const { PrismaService } = await import('./../src/prisma/prisma.service.js');

describe('Legacy mode (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: async () => [{ ok: 1 }] })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('健康检查放行', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(res.body.code).toBe(200000);
  });

  it('业务接口返回 501 + 501000', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/sync/snapshot')
      .expect(501);

    expect(res.body).toMatchObject({
      code: 501000,
      data: null,
    });
    expect(res.headers['x-trace-id']).toBeTruthy();
    expect(res.body.traceId).toBeTruthy();
  });

  it('登录/登出已放行，不再 501', async () => {
    const send = await request(app.getHttpServer())
      .post('/api/auth/otp/send')
      .send({ staffId: '0001018' });

    expect(send.status).not.toBe(501);

    const logout = await request(app.getHttpServer()).post('/api/auth/logout');
    expect(logout.status).toBe(401);
  });

  it('员工目录已放行（无 token 走鉴权，不再 501）', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/staff')
      .expect(401);

    expect(res.body.code).toBe(401100);
  });

  it('未知路由同样 501', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/not-exists')
      .expect(501);

    expect(res.body.code).toBe(501000);
  });
});
