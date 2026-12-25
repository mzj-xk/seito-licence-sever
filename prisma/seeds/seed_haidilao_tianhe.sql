-- 种子数据：海底捞集团 → 海底捞天河汽车客运站店
-- 仅用于本地开发库；不改旧表结构，可重复执行（ON CONFLICT DO NOTHING）

BEGIN;

-- 客户
INSERT INTO li_client (
  code, type, status, name1, name2, bill_name, ma_name,
  tel, email, address1, address2, address3,
  country, region, install_date, contact_date, remarks
) VALUES (
  'C93002', 'C', 'N', '海底捞集团', 'Haidilao Group', '海底捞集团', '海底捞集团',
  '020-8888 6688', 'contact@haidilao.example', NULL, NULL, NULL,
  'CHA', NULL, '2024-06-01', '2026-12-01', '种子客户：海底捞集团'
) ON CONFLICT (code) DO NOTHING;

-- 保养状态（no_ma 分类联调）：保养合同，到期 2027-12-31
UPDATE li_client
SET warranty_type = 'SH', warranty_end_date = '2027-12-31'
WHERE code = 'C93002';

-- 门店
INSERT INTO li_client (
  code, type, status, office_code, name1, name2, bill_name,
  tel, email, address1, address2, address3,
  country, region, install_date, contact_date, remarks
) VALUES (
  'S93002', 'S', 'N', 'C93002', '海底捞天河汽车客运站店', 'Haidilao Tianhe Coach Station Branch', '海底捞集团',
  '020-8888 6699', 'tianhe@haidilao.example',
  '广州市天河区天河汽车客运站', NULL, NULL,
  'CHA', NULL, '2024-06-15', '2026-12-01',
  '种子门店：地址用于 geofence / geocode 联调'
) ON CONFLICT (code) DO NOTHING;

UPDATE li_client
SET warranty_type = 'SH', warranty_end_date = '2027-12-31'
WHERE code = 'S93002';

COMMIT;
