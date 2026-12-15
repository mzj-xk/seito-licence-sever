# seito-licence-server

许可证服务后端，基于 NestJS 12 + TypeScript（ESM）。

## 技术栈

| 类别 | 选型 |
| --- | --- |
| 运行时 | Node.js 22 LTS |
| 框架 | NestJS 12 |
| 语言 | TypeScript 6（`strict`） |
| 配置校验 | `@nestjs/config` + Zod |
| 参数校验 | `class-validator` + `class-transformer` |
| 测试 | Vitest（单元 + e2e） |
| 代码检查 | oxlint + Prettier |

## 环境要求

- Node.js >= 22（见 `.nvmrc`，推荐 22.22.3 及以上，`@nestjs/schematics` 要求该版本）
- npm >= 10

## 快速开始

```bash
cp .env.example .env
npm install
npm run start:dev
```

启动后访问 `GET http://localhost:3000/api`，应返回 `Hello World!`。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run start:dev` | 开发模式（watch） |
| `npm run start:prod` | 运行构建产物 `dist/main` |
| `npm run build` | 编译到 `dist/` |
| `npm run lint` | oxlint 类型感知检查 |
| `npm run format` | Prettier 格式化 |
| `npm test` | 单元测试 |
| `npm run test:e2e` | e2e 测试 |
| `npm run test:cov` | 覆盖率 |

## 目录结构

```
src/
├── main.ts              # 启动入口：创建应用、监听端口
├── app.setup.ts         # 全局配置（/api 前缀、ValidationPipe、停机钩子）
├── app.module.ts        # 根模块
├── config/
│   └── env.schema.ts    # 环境变量 Zod 校验
├── common/              # 跨模块共享（装饰器、过滤器、守卫、拦截器）
└── modules/             # 业务模块，按 feature 划分
test/                    # e2e 测试
```

新增业务模块放在 `src/modules/<feature>/`，模块之间只通过 service 公开方法交互。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development` / `test` / `production` |
| `PORT` | `3000` | HTTP 监听端口 |

变量在启动时由 `src/config/env.schema.ts` 校验，非法值会直接导致启动失败。配置统一通过 `ConfigService` 读取，不要直接访问 `process.env`。

## 开发约定

完整的后端开发规范见 `.devin/skills/nestjs-backend/SKILL.md`（分层职责、DTO 校验、异常与响应格式、鉴权、测试、安全基线）。提交前请确保 `npm run lint`、`npm test`、`npm run build` 全部通过。
