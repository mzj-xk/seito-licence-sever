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
  /** 登录会话每日截点（小时，香港时间 0-23）：默认 02:00 全部失效，需重新登录 */
  SESSION_CUTOFF_HOUR: z.coerce.number().int().min(0).max(23).default(2),
  /** 交付令牌有效期（天）：客户扫码下载电子维修单的链接有效期，默认 7 天 */
  DELIVERY_TOKEN_TTL_DAYS: z.coerce
    .number()
    .int()
    .positive()
    .max(365)
    .default(7),
  /** 电子工单 JPG 私有目录；默认 <repo>/private/sr-docs，不静态暴露 */
  SR_DOCUMENT_DIR: z.string().optional(),
  /** 日志目录（按日期分文件 app-YYYY-MM-DD.log）；默认 <repo>/logs */
  LOG_DIR: z.string().optional(),
  /** 写入文件的最低级别：error / warn / log / debug / verbose */
  LOG_LEVEL: z
    .enum(['error', 'warn', 'log', 'debug', 'verbose'])
    .default('log'),
  /** false 时只打控制台，不写文件（测试/本地可关） */
  LOG_TO_FILE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  /** 日志保留天数，超期文件在启动/切日时删除 */
  LOG_RETENTION_DAYS: z.coerce.number().int().positive().max(365).default(14),
  /** 交付链接的对外基地址（二维码里的域名）；不配时用请求的 Origin */
  PUBLIC_BASE_URL: z.string().url().optional(),
  /** 到場地理围栏半径（米）：`ON_SITE` 必须带 lat/lng，超出半径返回 403 + 403101 */
  GEOFENCE_RADIUS_M: z.coerce
    .number()
    .int()
    .positive()
    .max(10_000)
    .default(100),
  /** 高德 Web 服务 Key（geocode 用）；不配时围栏按 fail-open 放行并告警 */
  AMAP_WEB_KEY: z.string().min(1).optional(),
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
  /** App 未显式上报 provider 时的默认推送渠道 */
  PUSH_DEFAULT_PROVIDER: z.enum(['fcm', 'jpush']).default('jpush'),
  /** 极光推送（大陆 Android / 港澳通用）：默认关闭 */
  JPUSH_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  JPUSH_DRY_RUN: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  JPUSH_APP_KEY: z.string().min(1).optional(),
  JPUSH_MASTER_SECRET: z.string().min(1).optional(),
  /** 极光通知的兜底 alert 文案（默认空，App 从 extras 本地化） */
  JPUSH_ALERT: z.string().optional(),
  /** iOS 推送环境：true = 生产 APNs，false = 开发（沙盒） */
  JPUSH_APNS_PRODUCTION: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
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
