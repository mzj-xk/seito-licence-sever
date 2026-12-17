import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
// ConfigModule.forRoot 在导入时读取 env，必须先设置再动态导入 AppModule
process.env.RATE_LIMIT_ENABLED = 'false';
// 本地 .env 可能开了 AUTH_ENFORCE，e2e 统一关掉，鉴权相关用例在 session-guard.e2e 单独开
process.env.AUTH_ENFORCE = 'false';

const { AppModule } = await import('./../src/app.module.js');
const { configureApp } = await import('./../src/app.setup.js');
const { PrismaService } = await import('./../src/prisma/prisma.service.js');

describe('AppController (e2e)', () => {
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

  it('/api (GET) 返回统一信封', async () => {
    const res = await request(app.getHttpServer()).get('/api').expect(200);

    expect(res.body).toMatchObject({
      code: 200000,
      message: 'OK',
      data: 'Hello World!',
    });
    expect(res.body.traceId).toBeTruthy();
    expect(res.headers['x-trace-id']).toBe(res.body.traceId);
  });

  it('/api/health 返回服务与数据库状态', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(res.body.code).toBe(200000);
    expect(res.body.data).toMatchObject({ status: 'ok', db: 'up' });
  });

  it('/api/sync/batch 已停用：返回 501 并指向新接口', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/sync/batch')
      .send({ operations: [] })
      .expect(501);

    expect(res.body.code).toBe(500100);
    expect(res.body.message).toContain('staff-status');
  });

  it('未知路由返回通用「资源不存在」业务码', async () => {
    const res = await request(app.getHttpServer()).get('/api/nope').expect(404);

    expect(res.body.code).toBe(404000);
    expect(res.body.data).toBeNull();
  });

  afterEach(async () => {
    await app.close();
  });
});
