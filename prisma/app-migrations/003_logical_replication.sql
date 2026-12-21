-- 数据库变更监听（PostgreSQL 逻辑复制）
-- 只改表的 replica identity 与发布，不改任何列；复制槽由后端启动时自动创建。

ALTER TABLE "li_job_order" REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'li_app_pub') THEN
    CREATE PUBLICATION "li_app_pub" FOR TABLE "li_job_order";
  END IF;
END
$$;
