import { z } from 'zod';

export const EnvSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),
  DATABASE_URL: z.string().min(1),
  UPLOAD_DIR: z.string().optional(),
  /** 反向代理层数：决定 req.ip 是否可信，默认 1（单层 nginx） */
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  RATE_LIMIT_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  RATE_LIMIT_TTL_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_LIMIT: z.coerce.number().int().positive().default(120),
  /** 邮件发送（AWS SES SMTP）；不配则 MailService 处于禁用态 */
  /** false 时只把验证码打到日志，不真的发邮件（本地开发用） */
  MAIL_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  MAIL_HOST: z.string().min(1).optional(),
  MAIL_PORT: z.coerce.number().int().positive().max(65535).default(587),
  /** 465 用 true（TLS 包装），587/25/2587 用 false（STARTTLS） */
  MAIL_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  MAIL_USER: z.string().min(1).optional(),
  MAIL_PASSWORD: z.string().min(1).optional(),
  MAIL_FROM: z.string().min(1).optional(),
  /** 登录用 OTP：有效期（分钟）/ 单个验证码允许的最大错误次数 / 重发冷却（秒） */
  OTP_TTL_MINUTES: z.coerce.number().int().positive().default(10),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_RESEND_COOLDOWN_SEC: z.coerce.number().int().positive().default(60),
  /** 登录 token 有效期（小时） */
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(24),
  /**
   * 到場地理围栏：true 时 `ON_SITE` 必须带 lat/lng，且距门店超过
   * `GEOFENCE_RADIUS_M` 返回 403 + 403101。开发默认关闭。
   */
  GEOFENCE_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  GEOFENCE_RADIUS_M: z.coerce.number().int().positive().max(10_000).default(100),
  /** 高德 Web 服务 Key（geocode 用）；不配时围栏按 fail-open 放行并告警 */
  AMAP_WEB_KEY: z.string().min(1).optional(),
  /**
   * 旧库迁移熔断：true 时除 `/api/health` 外的业务接口统一返回 501。
   * 迁移完成后设为 false，或按接口逐个放行（见 legacy-mode.middleware.ts）。
   */
  LEGACY_MODE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  /**
   * 数据库变更监听（PostgreSQL 逻辑复制）：
   * 桌面端直连数据库写工单，后端通过 pgoutput 感知变更并推送 WS 事件。
   */
  DB_EVENTS_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  DB_EVENTS_SLOT: z.string().min(1).default('li_app_slot'),
  /** FCM 推送（后台唤醒）：默认关闭，凭据通过环境变量提供 */
  FCM_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  /** 仅供测试：true 时只打日志不真正发送（没有凭据/网络时联调） */
  FCM_DRY_RUN: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  FCM_PROJECT_ID: z.string().min(1).optional(),
  FCM_CLIENT_EMAIL: z.string().min(1).optional(),
  FCM_PRIVATE_KEY: z.string().min(1).optional(),
  DB_EVENTS_PUBLICATION: z.string().min(1).default('li_app_pub'),
  /**
   * 调试用的只读数据库浏览器（`GET /api/db/*`）。
   * 不设置时仅非 production 开启；显式 true / false 可强制打开或关闭。
   */
  DB_BROWSER_ENABLED: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
});

export type Env = z.infer<typeof EnvSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(config);

  if (!parsed.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(parsed.error)}`,
    );
  }

  return parsed.data;
}
