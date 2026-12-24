-- 虚拟测试 SR：不绑定任何门店/工单，用于验证电子工单 JPG 渲染与下载链路
-- 仅用于本地开发库；可重复执行
BEGIN;

INSERT INTO li_service_record (
  sr_number, job_number, client_code, handle_staff,
  arr_datetime, dept_datetime, create_datetime,
  charge_type, charge_hours, charge_amt, part_total, remark
) VALUES (
  'SR999001', NULL, NULL, '0001234',
  '2026-12-24 10:00:00', '2026-12-24 11:30:00', '2026-12-24 11:35:00',
  'HR', 2, 2900.00, 1215.00, '虚拟测试单：电子工单渲染验证'
) ON CONFLICT (sr_number) DO NOTHING;

-- 两台设备（问题码取真实码表值，名称可解析）
INSERT INTO li_service_record_problem (
  sr_number, code, model_num, serial_num, problem_item, problem_set, problem_cause, remark, line
) VALUES
  ('SR999001', 'P0000001', 'I1118', 'F6KA08010020', 'PB000119', 'PS000022', 'PC000001', '更換打印頭後測試正常', 1),
  ('SR999001', 'P0000002', 'S1177', 'FLUF285092', 'PB000156', 'PS000011', 'PC000001', '重裝系統後恢復', 2)
ON CONFLICT (sr_number, code) DO NOTHING;

-- 一个零件
INSERT INTO li_service_record_part (
  sr_number, code, model_num, serial_num, part_code, qty, price, line
) VALUES
  ('SR999001', '00000001', 'I1118', 'F6KA08010020', '40N7344', 1, 1215.00, 1)
ON CONFLICT (sr_number, code) DO NOTHING;

COMMIT;

-- 特别费用（li_app_sr_fee，新表）
INSERT INTO "li_app_sr_fee" ("srNo", "type", "price", "currency", "remark")
SELECT 'SR999001', t.type, t.price, 'HKD', t.remark
FROM (VALUES
  ('TRANSPORT', 300.00, '來回運輸'),
  ('LOAN', 2500.00, '借機主機一台')
) AS t(type, price, remark)
WHERE NOT EXISTS (
  SELECT 1 FROM "li_app_sr_fee" WHERE "srNo" = 'SR999001'
);
