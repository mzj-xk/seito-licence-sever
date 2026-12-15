import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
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

  it('未知路由返回通用「资源不存在」业务码', async () => {
    const res = await request(app.getHttpServer()).get('/api/nope').expect(404);

    expect(res.body.code).toBe(404000);
    expect(res.body.data).toBeNull();
  });

  afterEach(async () => {
    await app.close();
  });
});
