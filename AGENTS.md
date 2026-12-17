# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them: the mistakes agents make in Nest apps, with recipes checked on the released packages. An agent loads a skill when a task matches it.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project, `src/main.ts` creates the app and listens on `PORT` (3000 by default), `src/app.module.ts` is the root module that imports the others, and `AppController` and `AppService` are samples. Unit tests sit beside the code as `*.spec.ts` and the e2e test is in `test/`; Vitest runs them (`npm test`, `npm run test:e2e`).

When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.

## Start here

Read `docs/HANDOFF.md` first: current feature status, what is intentionally missing, data/migration gotchas, and next steps. It is the fastest way to get oriented.

## This project

- `src/app.setup.ts` holds the app-wide configuration — the global `/api` prefix, CORS, the trace-id middleware, the global `ValidationPipe`, shutdown hooks — and is reused by `src/main.ts` and the e2e test. Add new global pipes, interceptors, filters and middleware there so tests and production stay in sync.
- `src/config/env.schema.ts` validates environment variables with Zod at boot; the app refuses to start on an invalid or missing value. Read configuration through `ConfigService`, never `process.env` directly. `.env.example` documents the expected variables.
- Responses use the envelope in `src/common/http/envelope.ts`: `{ code, message, data, traceId, timestamp }`, where `code` is the business code from `docs/03-api-contract.md` §1.2 (`200000` = OK). Business failures throw a `BusinessException` from `src/common/http/business.exception.ts` so both the HTTP status and the business code are correct; `AllExceptionsFilter` renders them. Every response also carries an `X-Trace-Id` header.
- Business modules go under `src/modules/<feature>/`; shared, domain-free code goes under `src/common/`.
- Data access goes through `PrismaService` (`src/prisma`, `@Global`). Schema lives in `prisma/schema.prisma`, migrations in `prisma/migrations` (Prisma 7 with the `@prisma/adapter-pg` driver adapter). The generated client is written to `src/generated/prisma` and is git-ignored — run `npm run db:generate` after changing the schema.
- Domain tables use the `li_` prefix (`li_staff`, `li_shop`, `li_job`). Job numbers come from the PostgreSQL sequence `li_job_seq`: `jobId` = `J<year>-<seq:4>`, `jobNo` = `<YY><MM>-<seq:5>` in HKT.
- `GET /api/jobs/today` filters `status=OPEN` + `type=FIELD_SUPPORT`, optionally by `staffId` query param — temporary until authentication lands.
- Login is `src/modules/auth`: `POST /auth/otp/send` + `POST /auth/otp/verify`. 验证码与会话持久化在 `li_staff_otp` / `li_session`（`AuthStore` 走 Prisma），重启不再掉线、多实例共享；单设备互踢仍未实现。`AUTH_ENFORCE` 默认 `false`（只记录日志），切 `true` 后除 `@Public()` 外都要求 `Authorization: Bearer <token>`。
- Parts (PRD §4.4): `src/modules/parts` owns CRUD and search, `src/modules/models` owns the model catalogue and `GET /models/{modelCode}/parts`. Compatibility is the `li_part_model` join table, so both directions are queries, never duplicated columns. `sort=min_stock_desc` orders by `minStock desc, code asc`; `kw` matches `code` / `nameZh` / `nameEn` case-insensitively.
- Parts are **soft deleted** (`deletedAt` + `status=DISCONTINUED`); every read filters `deletedAt: null`. Money is `Decimal(12,2)` plus a `currency` column (default `HKD`) — never `double`. `Part.code` is operator-supplied and unique (409 + `409101` on conflict).
- Static assets: `/uploads/` serves `UPLOAD_DIR` (user uploads, git-ignored); `/static/` serves the tracked `public/` directory, where `public/seed/parts/*.svg` hold the seed part icons. Seed icons are locally generated SVGs — do not swap in third-party images without checking their licence.
- Uploads: `POST /uploads` (multipart `file`, ≤5MB, png/jpeg/webp/gif) writes into `UPLOAD_DIR` (default `<repo>/uploads`, git-ignored) and returns `/uploads/<uuid>.<ext>`; `main.ts` serves that directory statically. Store only the URL in the database.
- Rate limiting uses `@nestjs/throttler` with `AppThrottlerGuard` (`src/common/http/app-throttler.guard.ts`), registered as `APP_GUARD`. Defaults come from `RATE_LIMIT_*` env vars; write endpoints tighten to 30/min and `POST /uploads` to 10/min via `@Throttle`, and `GET /api` is exempted with `@SkipThrottle`. `RATE_LIMIT_ENABLED=false` disables it entirely (tests). Storage is in-memory — multi-instance deployments need a shared store. `TRUST_PROXY` must match the proxy chain or `req.ip` is wrong.
- Job status changes go through `PATCH /api/jobs/{jobId}/status` and the transition table in `src/modules/jobs/job-status.ts` (`OPEN → COMPLETED|CANCELLED`, `COMPLETED|CANCELLED → OPEN`). Illegal transitions — including setting the current status — return `403` with code `403102`. Completing a job also sets `staffJobStatus = COMPLETED`; reopening resets it to `PENDING`. Every change emits a `job.updated` CloudEvent.
- Realtime: `RealtimeGateway`（`src/common/realtime`，Socket.IO namespace `/ws`）只负责握手鉴权、`staff:<staffId>` 房间与广播；业务事件走各自的 `XxxRealtime`（如 `JobsRealtime.emitJobEvent()`），不要直接 `server.emit`。`session.revoked` 由 `SessionEvents` 触发，只推给对应工号。
- Push payloads follow **CloudEvents 1.0** (contract §9) and are **structured data only — no copy, no customer PII**. Build them with `buildJobCloudEvent()` in `src/modules/jobs/job-events.ts`: `specversion` / `id` / `source` / `type` / `subject` / `time` / `traceid` + `data { jobId, jobNo, assigneeId, category }`. Never add a `summary`, title or any displayable text — clients localise from `type` + `jobNo`, and fetch shop details via `GET /jobs/{jobId}`. The old `summary` format in the contract is explicitly deprecated.
- Repo conventions for NestJS/TypeScript work live in `.devin/skills/nestjs-backend/SKILL.md`: Nest 12, ESM, Vitest, oxlint, class-validator DTOs, Zod for env/config, Prisma as the ORM.
- Commands: `npm run start:dev`, `npm run build`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run test:cov`, plus database: `npm run db:generate`, `npm run db:migrate`, `npm run db:deploy`, `npm run db:seed`, `npm run db:studio`. Before handing off a change, `npm run lint`, `npm test` and `npm run build` must pass.
- This project ships no third-party telemetry or analytics: do not add instrumentation that reports to an external service without asking the user first.
