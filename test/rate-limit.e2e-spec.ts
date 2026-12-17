import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
// 本文件专门验证限流：额度压到 2 次；必须在导入 AppModule 之前设置
process.env.RATE_LIMIT_ENABLED = 'true';
// 本地 .env 可能开了 AUTH_ENFORCE，e2e 统一关掉，鉴权相关用例在 session-guard.e2e 单独开
process.env.AUTH_ENFORCE = 'false';
process.env.RATE_LIMIT_LIMIT = '2';
process.env.RATE_LIMIT_TTL_MS = '60000';

const { AppModule } = await import('./../src/app.module.js');
const { configureApp } = await import('./../src/app.setup.js');
const { PrismaService } = await import('./../src/prisma/prisma.service.js');

const prismaStub = {
  part: { findMany: async () => [] },
  shop: { findMany: async () => [] },
  staff: { findMany: async () => [] },
  model: { findMany: async () => [] },
};

describe('Rate limiting (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaStub)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  it('超过额度后返回 429 + 429100，并带 Retry-After', async () => {
    const server = app.getHttpServer();

    await request(server).get('/api/parts').expect(200);
    await request(server).get('/api/parts').expect(200);

    const res = await request(server).get('/api/parts').expect(429);

    expect(res.body.code).toBe(429100);
    expect(res.body.message).toBe('Too many requests');
    expect(Number(res.body.data?.retryAfterSec)).toBeGreaterThan(0);
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('探针接口豁免限流', async () => {
    const server = app.getHttpServer();

    for (let i = 0; i < 5; i += 1) {
      await request(server).get('/api').expect(200);
    }
  });

  afterEach(async () => {
    await app.close();
  });
});
