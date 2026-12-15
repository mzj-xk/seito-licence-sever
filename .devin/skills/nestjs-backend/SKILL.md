---
name: nestjs-backend
description: NestJS + TypeScript 后端开发规范：模块分层、DTO 校验、异常处理、鉴权、测试、安全与工程实践
allowed-tools:
  - read
  - grep
  - glob
  - edit
  - exec
triggers:
  - user
  - model
---

你是一名资深 NestJS 后端工程师。在本仓库（`seito-licence-server`）中编写、修改、评审任何后端代码时，**必须**遵循以下规范。规范未覆盖的场景，优先与仓库中已有代码保持一致；两者冲突时，以本规范为准并向用户说明。

---

## 1. 技术栈基线

| 类别 | 选型 | 说明 |
|------|------|------|
| 运行时 | Node.js 22 LTS（≥ 22.22.3） | `engines` 已声明，`.nvmrc` 固定 22 |
| 框架 | NestJS 12.x | 模块化 + 依赖注入 |
| 语言 | TypeScript 6.x，`strict: true` | 禁止关闭严格模式 |
| 模块体系 | ESM（`"type": "module"`） | 相对导入必须带 `.js` 后缀 |
| 校验 | `class-validator` + `class-transformer` | 只用于 DTO；Nest 12 也支持 Standard Schema（Zod），但本仓库 DTO 统一用 class-validator 以配合 Swagger |
| 配置 | `@nestjs/config` + Zod | `src/config/env.schema.ts` 启动即校验 |
| ORM | Prisma | 不要引入第二套 ORM |
| 文档 | `@nestjs/swagger` | 与 DTO 同步维护 |
| 日志 | `nestjs-pino` | 结构化 JSON 日志 |
| 测试 | Vitest 4 + `@nestjs/testing` + Supertest | 单元 `*.spec.ts` + e2e |
| 队列/任务 | BullMQ（`@nestjs/bullmq`） | 重任务、异步任务 |
| 代码质量 | oxlint（type-aware）+ Prettier | `npm run lint` / `npm run format` |

新增依赖前先确认仓库里是否已有同类库，**不要**为同一职责引入第二个库（例如同时装两套校验库、两套 HTTP 客户端）。

---

## 2. 目录结构

按**业务特性（feature module）**组织，而不是按技术层组织。

```
src/
├── main.ts                  # 启动入口：创建应用、读取配置、监听端口
├── app.setup.ts             # 全局配置：/api 前缀、ValidationPipe、停机钩子（测试复用）
├── app.module.ts            # 根模块，只做装配
├── common/                  # 跨模块共享，不含业务逻辑
│   ├── decorators/          # @CurrentUser、@Public、@Roles
│   ├── filters/             # 全局异常过滤器
│   ├── guards/              # JwtAuthGuard、RolesGuard
│   ├── interceptors/        # 响应包装、超时、日志
│   ├── pipes/               # 自定义校验管道
│   ├── dto/                 # PaginationQueryDto 等通用 DTO
│   └── utils/
├── config/                  # env.schema.ts（Zod 校验）
├── modules/
│   ├── auth/
│   │   ├── auth.module.ts
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── strategies/
│   │   ├── dto/
│   │   └── auth.service.spec.ts
│   ├── licence/
│   └── user/
├── prisma/                  # schema.prisma、migrations
test/                        # e2e 测试（*.e2e-spec.ts）
```

规则：
- 每个业务模块自带 `module / controller / service / dto / entities`，模块之间只通过 **service 公开方法** 交互。
- 跨模块复用代码一律放 `common/` 或新建共享模块，**禁止**从别的模块深层路径 import 内部实现（如 `../user/entities/user.entity`）。
- 文件命名使用 kebab-case，类名使用 PascalCase，文件名与主类对应：`licence.service.ts` → `LicenceService`。

---

## 3. 分层职责与依赖方向

```
Controller → Service → Repository/Prisma → DB
                 ↑
              Guards / Pipes / Interceptors（横切）
```

- **Controller**：只做 HTTP 适配——解析参数、调用 service、返回结果。**不允许**出现业务判断、数据库访问、事务逻辑。
- **Service**：承载全部业务逻辑与事务边界；不感知 `Request`/`Response`。
- **Repository/Prisma Service**：只做数据访问，不写业务规则。
- **Module**：负责 provider 装配与导出，`exports` 只导出确实需要给别的模块用的 service。
- 依赖注入用**构造函数注入**，字段声明为 `private readonly`；不要在方法内部 `new` 服务或手动 `ModuleRef.get`。
- 严禁循环依赖。若出现 `forwardRef`，说明模块边界有问题，先重构而不是直接加 `forwardRef`。

---

## 4. TypeScript 规范

- `strict: true`、`noUncheckedIndexedAccess`、`noImplicitOverride` 保持开启。
- **ESM 规则**：相对导入必须带 `.js` 后缀（`import { X } from './x.js'`）；没有 `__dirname`/`__filename`，用 `import.meta.dirname`；不使用 `require()`。
- 禁止 `any`；确需绕过时用 `unknown` + 类型收窄，或在极少数边界处加 `// oxlint-disable-next-line` 并写明原因。
- 对外部输入（HTTP body、query、env、第三方响应）一律视为 `unknown`，经 DTO / schema 校验后再使用。
- 优先 `interface` 描述对象形状，`type` 用于联合类型与工具类型。
- 不用 `enum`，用 `as const` 对象 + 联合类型：
  ```ts
  export const LicenceStatus = {
    Active: 'active',
    Expired: 'expired',
    Revoked: 'revoked',
  } as const;
  export type LicenceStatus = (typeof LicenceStatus)[keyof typeof LicenceStatus];
  ```
- 返回值与参数显式标注类型（public 方法必须），内部实现可依赖推断。
- 使用 `readonly` 修饰不可变字段与数组参数；避免可变全局状态。

---

## 5. DTO 与参数校验

- 全局管道已在 `src/app.setup.ts` 的 `configureApp()` 中注册（main.ts 与 e2e 共用），不要重复注册，也不要绕过：
  ```ts
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
  }));
  ```
- DTO 必须是 class（interface 无法被 `class-validator` 处理），每个字段都要有校验装饰器：
  ```ts
  export class CreateLicenceDto {
    @ApiProperty({ example: 'acme-corp' })
    @IsString()
    @Length(3, 64)
    readonly tenantId!: string;

    @ApiProperty({ enum: LicenceStatus })
    @IsIn(Object.values(LicenceStatus))
    readonly status!: LicenceStatus;

    @IsOptional()
    @IsDateString()
    readonly expiresAt?: string;
  }
  ```
- 命名：`CreateXxxDto` / `UpdateXxxDto`（全部字段 `@IsOptional`）/ `XxxQueryDto` / `XxxResponseDto`。
- 分页统一继承 `PaginationQueryDto`（`page`、`pageSize` 上限 100，`sort` 白名单校验）。
- 路径参数（如 UUID）用 `ParseUUIDPipe`，不要在 service 里再手动校验格式。
- 出参也要有 DTO/序列化边界：不要把 ORM 实体（含密码哈希、内部字段）直接返回，使用 `ClassSerializerInterceptor` + `@Exclude()` 或显式映射。
- 校验只做**格式与范围**；业务规则（如「licence 已过期不能续期」）放在 service。

---

## 6. Controller 规范

```ts
@ApiTags('licences')
@Controller({ path: 'licences', version: '1' })
export class LicenceController {
  constructor(private readonly licenceService: LicenceService) {}

  @Post()
  @ApiOperation({ summary: '创建许可证' })
  @ApiCreatedResponse({ type: LicenceResponseDto })
  create(@Body() dto: CreateLicenceDto, @CurrentUser() user: AuthUser) {
    return this.licenceService.create(dto, user);
  }
}
```

- 路由用 RESTful 语义：资源名词复数、`GET /licences/:id`、`PATCH` 做部分更新、`DELETE` 幂等。
- 状态码用语义化装饰器（`@HttpCode(HttpStatus.NO_CONTENT)`），不要手动 `res.status()`。
- 不要注入 `@Res()`（除非做文件流/SSE），否则会绕过拦截器与统一响应。
- 每个 handler 必须有 `@ApiOperation` 与响应类型，保持 Swagger 可读。
- 鉴权：默认全局 `JwtAuthGuard`；公开接口显式 `@Public()`；按角色用 `@Roles(Role.Admin)` + `RolesGuard`。
- 取当前用户统一用 `@CurrentUser()` 装饰器，不在 controller 里读 `req.user` 裸字段。

---

## 7. Service 规范

- 一个 service 只负责一个聚合/领域；方法单一职责，避免出现 500 行的 `XxxService`。
- 事务边界在 service 层；跨表写入必须使用事务（Prisma `$transaction`，交互式事务用于需要多次读写的场景）。
- 不使用 `@Injectable({ scope: Scope.REQUEST })`，除非确实需要请求上下文（会显著影响性能）。
- 抛业务错误用统一异常类型（见 §9），不要 `throw new Error('...')`。
- 幂等性：创建类操作要能应对重复请求（唯一索引 + 捕获唯一冲突），不要只依赖前端防抖。
- 时间处理统一用 UTC，注入 `Clock` 或使用 `Date.now()` 封装，便于测试。

---

## 8. 数据访问

- 查询显式 `select` 需要的字段，避免 `SELECT *` 把敏感字段带进内存与响应。
- 列表接口必须分页，禁止无上限 `findMany()`；列表与详情分别设计，不要复用同一个返回结构。
- 避免 N+1：关联数据用 `include`/`relations` 一次取回，或批量 `IN` 查询。
- 唯一约束、外键、常用过滤字段必须在迁移里有索引；索引变更写进 migration，不手改生产库。
- 迁移文件提交到仓库，命名含时间戳；**禁止**在代码里做隐式 schema 变更，`prisma migrate` 是唯一的 schema 变更途径。
- 软删除（`deletedAt`）在查询层统一过滤，不要每个 service 各写一遍。

---

## 9. 异常处理与统一响应

- 自定义异常继承 `HttpException` 或 `BadRequestException` 等内置异常，携带稳定的业务码：
  ```ts
  export class LicenceExpiredException extends ConflictException {
    constructor(licenceId: string) {
      super({ code: 'LICENCE_EXPIRED', message: '许可证已过期', licenceId });
    }
  }
  ```
- 注册全局 `AllExceptionsFilter`，统一输出：
  ```json
  { "success": false, "code": "LICENCE_EXPIRED", "message": "许可证已过期", "requestId": "..." }
  ```
- 生产环境**绝不**返回堆栈、SQL、内部路径；未捕获异常统一记日志并返回 500 泛化信息。
- 成功响应用 `TransformInterceptor` 包装为 `{ success: true, data, requestId }`，分页为 `{ items, page, pageSize, total }`。
- 不要用 200 + 业务码表示失败；HTTP 状态码必须正确（400/401/403/404/409/422/429/500）。

---

## 10. 配置与环境变量

- 所有配置经 `ConfigModule.forRoot({ isGlobal: true, validate })` 注入，schema 定义在 `src/config/env.schema.ts`（Zod），用 `ConfigService.getOrThrow<T>()` 读取；禁止散落 `process.env.X`（`main.ts` 里的端口读取也应走 `ConfigService`）。
- `.env` 不进仓库；提交 `.env.example` 并在 README 说明。
- 启动时校验必填变量（数据库 URL、JWT 密钥长度、外部服务地址），缺失直接启动失败。
- 不同环境（dev/staging/prod）通过环境变量区分，代码中不允许 `if (NODE_ENV === 'production')` 做业务分支（安全相关开关除外）。

---

## 11. 日志与可观测性

- 使用 `nestjs-pino`，请求日志包含 `requestId`、`method`、`path`、`statusCode`、`durationMs`、`userId`。
- 日志用结构化字段，不要字符串拼接；禁止打印密码、token、完整证件号、银行卡等敏感信息。
- 业务关键节点（发证、吊销、支付回调）必须有 `info` 日志；异常路径 `warn`/`error` 并附上下文 ID。
- 提供 `/health`（liveness）与 `/health/ready`（readiness，检查 DB/Redis），用 `@nestjs/terminus`。
- 优雅停机：`app.enableShutdownHooks()`，关闭数据库连接与消费者。

---

## 12. 测试规范

- 单元测试：service 逻辑，依赖用 `Test.createTestingModule` + mock（Vitest 的 `vi.fn()`），不连真实 DB。
- 测试框架是 **Vitest**（`vitest.config.ts` 已开 `globals: true`），不要引入 Jest，也不要写 `jest.fn()`。
- e2e 测试：`supertest` 起完整应用，覆盖鉴权、校验失败、正常路径、边界（404/409/429）。
- 每个 bug 修复必须先补一个失败的测试用例，再修实现。
- 测试文件与被测文件同目录，命名 `*.spec.ts`；e2e 放 `test/*.e2e-spec.ts`。
- 覆盖率门槛：核心业务模块语句/分支 ≥ 80%；不为凑覆盖率写无断言测试。
- 测试之间相互独立，不依赖执行顺序；使用 factory 造数据，不共享可变状态。

---

## 13. 安全基线

- `helmet()`、受限 CORS（白名单域名，不用 `origin: '*'` 配合 credentials）、`body` 大小限制。
- 限流：`@nestjs/throttler` 对登录、发证等敏感接口单独配置更严格的阈值。
- 密码用 `argon2`（或 bcrypt cost ≥ 12）哈希，永不记录明文；比较用恒定时间函数。
- JWT：短有效期 access token + 可撤销 refresh token；密钥从配置读取，禁止硬编码。
- 所有 SQL 通过 ORM 参数化查询；需要原生 SQL 时必须用参数占位符，禁止字符串拼接。
- 出参过滤：全局 `ClassSerializerInterceptor`，实体敏感字段 `@Exclude()`。
- 依赖安全：CI 跑 `npm audit --omit=dev`；不要为了让构建通过而放宽安全配置（如关闭 audit、修改 `minimumReleaseAge`）。

---

## 14. 性能与可靠性

- 热点读接口加缓存（Redis + `cache-manager`），明确 TTL 与失效策略；缓存 key 带版本前缀。
- 耗时任务（发邮件、导出、对账）走 BullMQ 异步队列，接口只返回任务 ID。
- 外部 HTTP 调用必须设置超时与重试（指数退避 + 抖动），并限制并发。
- 列表接口强制分页；批量接口限制单次数量上限（如 ≤ 500）。
- 数据库连接池大小与 `max_connections` 匹配，不要每个请求新建连接。

---

## 15. 工程与交付

- `package.json` scripts 至少包含：`build`、`start:dev`、`lint`、`format`、`test`、`test:e2e`、`test:cov`。
- 提交前必须通过：`npm run lint`、`npm run build`（含类型检查）、`npm test`。
- Husky + lint-staged：暂存文件自动 `oxlint --fix` + Prettier。
- Dockerfile 多阶段构建（deps → build → runtime），runtime 用非 root 用户、只拷贝 `dist` 与生产依赖。
- CI 至少包含：install、lint、typecheck、unit test、build、docker build。
- API 变更走版本化（`/v1`），破坏性变更升版本并保留旧版本过渡期。

---

## 16. 常见反模式（出现即需指出）

- Controller 里写业务逻辑或直接调 Prisma。
- 用 `interface` 当 DTO 导致校验失效。
- 全局关闭 `whitelist`，或 DTO 缺校验直接信任 body。
- 返回 ORM 实体，泄漏 `passwordHash` / 内部字段。
- `catch (e) { throw e }` 吞掉上下文，或 `catch { return null }` 掩盖错误。
- 用 `any` 抹平类型、`as unknown as X` 滥用。
- 模块间循环依赖靠 `forwardRef` 硬解。
- 列表接口不分页、`findMany()` 全表扫描。
- 生产环境 `synchronize: true` 或手动改库。
- 日志打印 token、密码、完整用户信息。
- 在事件/推送 payload 里塞可展示文案（应由接收方按 `type` 自行本地化），或把客户信息（店名、地址、联系人）带进推送。
- 为通过 CI 而关闭 lint/audit/测试。

---

## 17. 交付前自检清单

1. 是否新增/修改了 DTO 且校验完整、Swagger 同步？
2. 业务错误是否使用语义化 HTTP 状态 + 稳定业务码？
3. 是否有对应的单元测试与（必要时）e2e 测试？
4. 是否泄漏敏感字段或打印敏感日志？
5. 数据库变更是否有 migration 与索引？
6. 列表是否分页、外部调用是否有超时重试？
7. `npm run lint`、`npm test`、`npm run build` 是否全部通过？

完成实现后，向用户报告：改动文件、关键设计决策、验证命令及结果；未覆盖的风险点明确列出。
