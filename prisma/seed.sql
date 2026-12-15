-- 开发/演示用种子数据（可重复执行）

INSERT INTO "li_staff" ("staffId", "name", "nameEn", "position", "initials", "email", "updatedAt")
VALUES
  ('S001', '陳大文', 'Frankie Chan', '現場支援工程師', 'FC', 'frankie.chan@seito.example', now()),
  ('S002', '李小明', 'Ming Lee', '現場支援工程師', 'ML', 'ming.lee@seito.example', now())
ON CONFLICT ("staffId") DO UPDATE
SET "name" = EXCLUDED."name", "updatedAt" = now();

INSERT INTO "li_shop" ("clientCode", "name", "address", "contact", "tel", "region", "lat", "lng", "maActive", "updatedAt")
VALUES
  ('C001', '稻香-尖沙咀店', '香港尖沙咀彌敦道63號', '陳生', '+852 2123 4567', 'HK', 22.2988, 114.1722, true, now()),
  ('C002', '稻香-旺角店', '香港旺角西洋菜南街1號', '黃小姐', '+852 2234 5678', 'HK', 22.3193, 114.1694, false, now()),
  ('C003', '海港-澳門店', '澳門新口岸友誼大馬路', '李生', '+853 2871 1234', 'MO', 22.1936, 113.5439, true, now())
ON CONFLICT ("clientCode") DO UPDATE
SET "name" = EXCLUDED."name", "updatedAt" = now();

INSERT INTO "li_job" (
  "jobId", "jobNo", "type", "status", "staffJobStatus", "priority", "problem",
  "maintenanceType", "maintenanceNote", "maintenanceAt", "expectedArriveAt",
  "assigneeId", "shopCode", "createdAt", "updatedAt"
)
VALUES
  ('J2026-90001', '2612-90001', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'URGENT',
   '收銀機無法開機，螢幕黑屏', '人工及零件', '客戶反映早上開始',
   '2026-12-20 02:00:00+00', NULL, 'S001', 'C001', now(), now()),
  ('J2026-90002', '2612-90002', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'NORMAL',
   '廚房印機漏紙', '只包人工', NULL, NULL,
   '2026-12-16 08:00:00+00', 'S001', 'C002', now(), now())
ON CONFLICT ("jobId") DO NOTHING;

-- 发号器从 1000 起，避免与示例工单编号冲突
SELECT setval('li_job_seq', 1000, true);
