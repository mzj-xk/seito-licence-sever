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

Read `docs/legacy-todo.md` first: the `li_app_*` naming convention, tables still to build, write-path gotchas, and open questions. Legacy DB structure lives in `docs/db/seitoLicence_schema.sql` (real DDL) and `docs/db/seitoLicence_schema.md`; code tables in `docs/legacy-enums.md`; the App-facing API is documented in `docs/app-api-guide.md`.

## This project

- **Time zone gotcha**: `PrismaService` passes `options: '-c timezone=UTC'` to the pg adapter. Without it, the driver parses `timestamptz` wall-clock values as UTC and every Date read is shifted by the server's offset (broke OTP/session/token expiry). Never remove it; compare dates in JS only after this is in place.
- **Legacy DB mode**: the backend sits on `seito_licence_legacy`, a copy of the 世通 production schema, and coexists with the old desktop software writing the same tables. Rules: never alter legacy table structure; new features only add tables; every new table is named `li_app_*` and owned by Prisma migrations; legacy tables (`mn_*`, `li_*`) are accessed via `PrismaService.$queryRaw` with hand-written row interfaces and are **not** in `schema.prisma`. `li_app_*` FK widths follow legacy `char` types: staff `char(7)`, client/shop `char(6)`, SR `char(8)`, job `char(10)`.

- `src/app.setup.ts` holds the app-wide configuration — the global `/api` prefix, CORS, the trace-id middleware, the global `ValidationPipe`, shutdown hooks — and is reused by `src/main.ts` and the e2e test. Add new global pipes, interceptors, filters and middleware there so tests and production stay in sync.
- `src/config/env.schema.ts` validates environment variables with Zod at boot; the app refuses to start on an invalid or missing value. Read configuration through `ConfigService`, never `process.env` directly. `.env.example` documents the expected variables.
- Responses use the envelope in `src/common/http/envelope.ts`: `{ code, message, data, traceId, timestamp }`, where `code` is the business code from `docs/03-api-contract.md` §1.2 (`200000` = OK). Business failures throw a `BusinessException` from `src/common/http/business.exception.ts` so both the HTTP status and the business code are correct; `AllExceptionsFilter` renders them. Every response also carries an `X-Trace-Id` header.
- Business modules go under `src/modules/<feature>/`; shared, domain-free code goes under `src/common/`.
- Data access goes through `PrismaService` (`src/prisma`, `@Global`). Schema lives in `prisma/schema.prisma`, migrations in `prisma/migrations` (Prisma 7 with the `@prisma/adapter-pg` driver adapter). The generated client is written to `src/generated/prisma` and is git-ignored — run `npm run db:generate` after changing the schema.
- Jobs live in `li_job_order`; `jobId`/`jobNo` are both the legacy `job_number` (single id, `char(10)` — `trim()` on read). `POST /api/jobs` is **Web-debug only** and numbers jobs with `max(right(job_number,5))+1`; production numbering via `li_generate_number` is still an open question (see `docs/legacy-todo.md`).
- `li_job_order.status` is a legacy `char` code (`'O'` = open …), see `docs/legacy-enums.md` for the full code table. Staff-facing progress (`PENDING/EN_ROUTE/ON_SITE`) is separate: `li_app_job_staff_status`, updated via `PATCH /api/jobs/{jobNumber}/staff-status` (App-only, `403100` for browser `Origin`).
- Login is `src/modules/auth`: `POST /auth/otp/send` + `POST /auth/otp/verify`, 工号来自 `mn_staff`，验证码发到 `mn_staff.email`；验证码与会话在 `li_app_otp` / `li_app_session`。`SessionGuard` 强制校验：除 `@Public()` 外都要求 `Authorization: Bearer <token>`（无灰度开关）。
- Parts/models/shops/records are **read-only** over legacy tables: `src/modules/parts` (`li_part`, `li_part_item`, `li_model`), `src/modules/hardware` (`li_item`, `li_client_hardware`, plus the shops/records controllers over `li_client`/`li_service_record*`). Writes belong to the desktop software.
- Static assets: `main.ts` still serves `UPLOAD_DIR` at `/uploads/` and `public/` at `/static/`; there is no upload endpoint yet — an upload path comes with the SR module.
- Rate limiting uses `@nestjs/throttler` with `AppThrottlerGuard` (`src/common/http/app-throttler.guard.ts`), registered as `APP_GUARD`. Defaults come from `RATE_LIMIT_*` env vars; `otp/send` tightens to 5/min and `otp/verify` to 10/min via `@Throttle`, and `GET /api` + `/api/health` are exempted with `@SkipThrottle`. `RATE_LIMIT_ENABLED=false` disables it entirely (tests). Storage is in-memory — multi-instance deployments need a shared store. `TRUST_PROXY` must match the proxy chain or `req.ip` is wrong.
- Job status changes go through `PATCH /api/jobs/{jobNumber}/status` (open ↔ completed/cancelled on the legacy `status` char). Illegal transitions return `403` with code `403102`. Completing a job also sets `staffJobStatus = COMPLETED`; reopening resets it to `PENDING`. Every change emits a `job.*` CloudEvent from `JobsDbEventsService` (PostgreSQL logical replication on `li_job_order`), delivered **only to the assignee's `staff:<staffId>` room**; on reassignment the previous assignee is notified too. There is no broadcast-to-all for `job.*`.
- Geofence (`src/modules/geofence`): `EN_ROUTE → ON_SITE` validates distance to the shop when `GEOFENCE_ENABLED=true` — `403` + `403101` beyond `GEOFENCE_RADIUS_M` (default 100m), `400` + `400100` when lat/lng missing, fail-open when the shop can't be located or geocoded too coarsely. Shop coords come from Amap (GCJ-02), cached in `li_app_shop_location` keyed by an `addressHash` of the joined `li_client` address lines; `GET /api/shops/{code}/location` exposes the cache.
- Realtime: `RealtimeGateway`（`src/common/realtime`，Socket.IO namespace `/ws`）只负责握手鉴权、`staff:<staffId>` 房间与发送；业务事件由各自的 service 调用 `RealtimeGateway.emitToStaff(staffCode, event)`（如 `JobsDbEventsService` 处理数据库复制事件），不要直接 `server.emit`。`session.revoked` / `session.expired` 由 `SessionEvents` 触发（前者只推给对应工号，后者全局广播）。
- Push payloads follow **CloudEvents 1.0** (contract §9) and are **structured data only — no copy, no customer PII**. Build them with `buildJobCloudEvent()` in `src/modules/jobs/job-events.ts`: `specversion` / `id` / `source` / `type` / `subject` / `time` / `traceid` + `data { jobId, jobNo, assigneeId, category }`. Never add a `summary`, title or any displayable text — clients localise from `type` + `jobNo`, and fetch shop details via `GET /jobs/{jobId}`. The old `summary` format in the contract is explicitly deprecated.
- Repo conventions for NestJS/TypeScript work live in `.devin/skills/nestjs-backend/SKILL.md`: Nest 12, ESM, Vitest, oxlint, class-validator DTOs, Zod for env/config, Prisma as the ORM.
- Commands: `npm run start:dev`, `npm run build`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run test:cov`, plus database: `npm run db:generate`, `npm run db:migrate`, `npm run db:deploy`, `npm run db:studio` (`db:seed` is a stub — the old seed.sql is archived in `docs/archive/prisma-old/`; legacy data comes from the copied DB). Before handing off a change, `npm run lint`, `npm test` and `npm run build` must pass.
- This project ships no third-party telemetry or analytics: do not add instrumentation that reports to an external service without asking the user first.
