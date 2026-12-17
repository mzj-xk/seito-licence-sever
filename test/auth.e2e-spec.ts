import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { FakeAuthStore } from './support/fake-auth-store.js';

process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
process.env.RATE_LIMIT_ENABLED = 'false';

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

const staffById: Record<string, FakeStaff | null> = {
  '0001018': mike,
  '0009999': { ...mike, staffId: '0009999', email: null },
};

describe('Auth OTP (e2e)', () => {
  let app: INestApplication<App>;
  const sent: Array<{ to: string; subject: string; html: string }> = [];

  beforeEach(async () => {
    sent.length = 0;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        staff: {
          findUnique: async ({ where }: { where: { staffId: string } }) =>
            staffById[where.staffId] ?? null,
        },
      })
      .overrideProvider(AuthStore)
      .useValue(new FakeAuthStore())
      .overrideProvider(MailService)
      .useValue({
        enabled: true,
        send: async (mail: { to: string; subject: string; html: string }) => {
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

  function codeOf(mail: { subject: string }): string {
    const match = /\b(\d{6})\b/.exec(mail.subject);

    if (!match) {
      throw new Error(`验证码不在邮件标题里: ${mail.subject}`);
    }

    return match[1] as string;
  }

  it('发码 → 校验 → 拿到 token，且同一个码不能再用', async () => {
    const sendRes = await request(app.getHttpServer())
      .post('/api/auth/otp/send')
      .send({ staffId: '0001018' })
      .expect(200);

    expect(sendRes.body).toMatchObject({
      code: 200000,
      data: { emailMasked: 'm***@seitopos.com' },
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe('mikemai@seitopos.com');

    const code = codeOf(sent[0]!);

    const verifyRes = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ staffId: '0001018', code })
      .expect(200);

    expect(verifyRes.body.code).toBe(200000);
    expect(verifyRes.body.data.staff.staffId).toBe('0001018');
    expect(verifyRes.body.data.token).toMatch(/^[\w-]{40,}$/);

    const ttlHours =
      (new Date(verifyRes.body.data.expiresAt).getTime() - Date.now()) /
      3_600_000;
    expect(ttlHours).toBeGreaterThan(23.9);

    // 同一码再验一次 → 已核销
    const reuse = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ staffId: '0001018', code })
      .expect(400);
    expect(reuse.body.code).toBe(401104);
  });

  it('验证码错误返回 401103 并带剩余次数', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/otp/send')
      .send({ staffId: '0001018' })
      .expect(200);

    const wrong = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ staffId: '0001018', code: '000000' })
      .expect(400);

    expect(wrong.body).toMatchObject({
      code: 401103,
      data: { remainingAttempts: 4 },
    });
  });

  it('工号不存在返回 404104', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/otp/send')
      .send({ staffId: '1234567' })
      .expect(404);

    expect(res.body.code).toBe(404104);
    expect(sent).toHaveLength(0);
  });

  it('员工没绑邮箱返回 400102', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/otp/send')
      .send({ staffId: '0009999' })
      .expect(400);

    expect(res.body.code).toBe(400102);
    expect(sent).toHaveLength(0);
  });

  it('验证码格式不合法返回 400100', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/otp/verify')
      .send({ staffId: '0001018', code: '12' })
      .expect(400);

    expect(res.body.code).toBe(400100);
  });
});
