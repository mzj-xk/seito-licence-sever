# 归档：旧版应用库 schema / migrations / seed

这里保存的是 **迁移到旧库之前** 的后端自建库定义（`li_job`、`li_shop`、`li_device`、
`li_service_record` 等），已经不再使用。

- `schema.prisma`：旧应用库的 Prisma 模型（副本，仅作参考）
- `migrations/`：旧应用库的 14 条迁移
- `seed.sql`：旧演示数据（设备/工单/零件）

新架构下：
- 旧表（`mn_staff`、`li_client`、`li_item`、`li_job_order`、`li_service_record`…）由旧库/旧软件拥有，
  DDL 见 `docs/db/seitoLicence_schema.sql`
- 新表统一 `li_app_` 前缀，由新的 `prisma/schema.prisma` 管理
