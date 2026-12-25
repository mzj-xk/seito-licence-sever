-- 种子数据：瑞幸咖啡 → 瑞幸咖啡天汇创意园店
-- 仅用于本地开发库；不改旧表结构，可重复执行（ON CONFLICT DO NOTHING）

BEGIN;

-- 客户
INSERT INTO li_client (
  code, type, status, name1, name2, bill_name, ma_name,
  tel, email, address1, address2, address3,
  country, region, install_date, contact_date, remarks
) VALUES (
  'C93003', 'C', 'N', '瑞幸咖啡', 'Luckin Coffee', '瑞幸咖啡', '瑞幸咖啡',
  '020-8888 7788', 'contact@luckin.example', NULL, NULL, NULL,
  'CHA', NULL, '2024-09-01', '2026-12-01', '种子客户：瑞幸咖啡'
) ON CONFLICT (code) DO NOTHING;

-- 保养状态（no_ma 分类联调）：保养已过期（2026-05-01），应显示蓝色 no_ma
UPDATE li_client
SET warranty_type = 'SH', warranty_end_date = '2026-05-01'
WHERE code = 'C93003';

-- 门店
INSERT INTO li_client (
  code, type, status, office_code, name1, name2, bill_name,
  tel, email, address1, address2, address3,
  country, region, install_date, contact_date, remarks
) VALUES (
  'S93003', 'S', 'N', 'C93003', '瑞幸咖啡天汇创意园店', 'Luckin Coffee Tianhui Creative Park Branch', '瑞幸咖啡',
  '020-8888 7799', 'tianhui@luckin.example',
  '天河区员岗横路16号天汇创意园D座一号大堂', NULL, NULL,
  'CHA', NULL, '2024-09-15', '2026-12-01',
  '种子门店：地址用于 geofence / geocode 联调'
) ON CONFLICT (code) DO NOTHING;

UPDATE li_client
SET warranty_type = 'SH', warranty_end_date = '2026-05-01'
WHERE code = 'S93003';

COMMIT;
