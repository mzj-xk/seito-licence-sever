import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { FakeAuthStore } from './support/fake-auth-store.js';

process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
process.env.RATE_LIMIT_ENABLED = 'false';
// 这个文件专门验证「强制模式」，其余 e2e 保持默认的 AUTH_ENFORCE=false
process.env.AUTH_ENFORCE = 'true';

const { AppModule } = await import('./../src/app.module.js');
const { configureApp } = await import('./../src/app.setup.js');
const { PrismaService } = await import('./../src/prisma/prisma.service.js');
const { MailService } = await import('./../src/modules/mail/mail.service.js');
const { AuthStore } = await import('./../src/modules/auth/auth.store.js');

interface FakeStaff {
  staffId: string;
  name: string;
  nameEn: string | null;
  position: string | null;
  initials: string | null;
  email: string | null;
  entraOid: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const mike: FakeStaff = {
  staffId: '0001018',
  name: 'Mike',
  nameEn: null,
  position: '現場支援工程師',
  initials: 'M',
  email: 'mikemai@seitopos.com',
  entraOid: null,
  active: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('Session guard (e2e)', () => {
  let app: INestApplication<App>;
  const sent: Array<{ subject: string }> = [];

  beforeEach(async () => {
    sent.length = 0;

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        $queryRaw: async () => [{ ok: 1 }],
        staff: {
          findUnique: async ({ where }: { where: { staffId: string } }) =>
            where.staffId === mike.staffId ? mike : null,
          findMany: async () => [],
        },
      })
      .overrideProvider(AuthStore)
      .useValue(new FakeAuthStore())
      .overrideProvider(MailService)
      .useValue({
        enabled: true,
        send: async (mail: { subject: string }) => {
          sent.push(mail);
          return '<id@seito.online>';
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  afterAll(() => {
    delete process.env.AUTH_ENFORCE;
  });

  /** 走完整 OTP 流程拿 token */
  async function login(): Promise<string> {
    await request(app.getHttpServer())
      .post('/api/auth/otp/send')
      .send({ staffId: mike.staffId })
      .expect(200);

    const code = /\b(\d{6})\b/.exec(sent[0]!.subject)![1]!;

    const res = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ staffId: mike.staffId, code })
      .expect(200);

    return res.body.data.token as string;
  }

  it('公开接口无需 token：根路由与探活', async () => {
    await request(app.getHttpServer()).get('/api').expect(200);

    const health = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(health.body.data.db).toBe('up');
  });

  it('业务接口缺少 token 返回 401 / 401100', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/staff')
      .expect(401);

    expect(res.body).toMatchObject({ code: 401100 });
  });

  it('无效 token 返回 401', async () => {
    await request(app.getHttpServer())
      .get('/api/staff')
      .set('Authorization', 'Bearer not-a-token')
      .expect(401);
  });

  it('登录后带 token 可以访问业务接口', async () => {
    const token = await login();

    const res = await request(app.getHttpServer())
      .get('/api/staff')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body).toMatchObject({ code: 200000, data: { staff: [] } });
  });

  it('登出后 token 立即失效', async () => {
    const token = await login();

    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/staff')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('过期会话返回 401', async () => {
    await app.get(AuthStore).saveSession('expired-token', {
      staffId: mike.staffId,
      expiresAt: Date.now() - 1,
    });

    await request(app.getHttpServer())
      .get('/api/staff')
      .set('Authorization', 'Bearer expired-token')
      .expect(401);
  });
});
