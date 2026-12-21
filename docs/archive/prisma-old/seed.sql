-- 开发/演示用种子数据（可重复执行）

-- 员工工号为 7 位纯数字；旧种子用的 S0xx 在这里就地迁移，
-- li_job.assigneeId 由外键 ON UPDATE CASCADE 一并更新
UPDATE "li_staff" SET "staffId" = '1000001' WHERE "staffId" = 'S001'
  AND NOT EXISTS (SELECT 1 FROM "li_staff" WHERE "staffId" = '1000001');
UPDATE "li_staff" SET "staffId" = '1000002' WHERE "staffId" = 'S002'
  AND NOT EXISTS (SELECT 1 FROM "li_staff" WHERE "staffId" = '1000002');

INSERT INTO "li_staff" ("staffId", "name", "nameEn", "position", "initials", "email", "updatedAt")
VALUES
  ('1000001', '陳大文', 'Frankie Chan', '現場支援工程師', 'FC', 'mhvx9s3h@seito.example', now()),
  ('1000002', '李小明', 'Ming Lee', '現場支援工程師', 'ML', '3nu5r5dm@seito.example', now()),
  ('0001018', 'Mike', NULL, '現場支援工程師', 'M', 'mikemai@seitopos.com', now()),
  ('0001234', 'Zoey', NULL, '現場支援工程師', 'Z', 'zoey@seitopos.com', now()),
  -- 「分身」账号：工号独立、邮箱独立，用于双设备登录/互踢测试
  ('1001018', 'Mike分身', NULL, '現場支援工程師', 'M2', '1064276001@qq.com', now()),
  ('0001235', 'Zoey分身', NULL, '現場支援工程師', 'Z2', 'zhengjieyi@126.com', now())
ON CONFLICT ("staffId") DO UPDATE
SET "name" = EXCLUDED."name", "email" = EXCLUDED."email", "updatedAt" = now();

-- 連鎖線
INSERT INTO "li_chain" ("code", "nameZh", "nameEn", "updatedAt")
VALUES
  ('TAO-HS', '稻香集團', 'Rice Grain Group', now()),
  ('HHG', '海港飲食集團', 'Harbour Group', now())
ON CONFLICT ("code") DO UPDATE
SET "nameZh" = EXCLUDED."nameZh", "nameEn" = EXCLUDED."nameEn", "updatedAt" = now();

-- 客戶 / 服務主體
INSERT INTO "li_client" (
  "clientCode", "chainCode", "nameZh", "nameEn", "billName", "maName",
  "tel", "fax", "email", "address", "region",
  "maActive", "warrantyStart", "warrantyEnd", "remark", "updatedAt"
)
VALUES
  ('C001', 'TAO-HS', '稻香集團', 'Rice Grain Group',
   '稻香集團有限公司', '稻香集團',
   '+852 2123 4500', '+852 2123 4501', 'group@ricegrain.example',
   '香港尖沙咀彌敦道63號', 'HK',
   true, '2026-01-01 00:00:00+00', '2027-12-31 00:00:00+00', NULL, now()),
  ('C002', 'HHG', '海港飲食集團', 'Harbour Group',
   '海港飲食集團有限公司', '海港飲食集團',
   '+853 2871 1200', NULL, 'group@harbour.example',
   '澳門新口岸友誼大馬路', 'MO',
   true, '2026-06-01 00:00:00+00', '2027-05-31 00:00:00+00', NULL, now())
ON CONFLICT ("clientCode") DO UPDATE
SET "chainCode" = EXCLUDED."chainCode", "nameZh" = EXCLUDED."nameZh",
    "nameEn" = EXCLUDED."nameEn", "billName" = EXCLUDED."billName",
    "maName" = EXCLUDED."maName", "tel" = EXCLUDED."tel", "fax" = EXCLUDED."fax",
    "email" = EXCLUDED."email", "address" = EXCLUDED."address",
    "region" = EXCLUDED."region", "maActive" = EXCLUDED."maActive",
    "warrantyStart" = EXCLUDED."warrantyStart", "warrantyEnd" = EXCLUDED."warrantyEnd",
    "remark" = EXCLUDED."remark", "updatedAt" = now();

-- 門店
INSERT INTO "li_shop" (
  "shopCode", "clientCode", "name", "nameEn", "address", "contact",
  "tel", "region", "lat", "lng", "maActive",
  "broadbandCompany", "broadbandExpiry", "fixedIp", "currentIp",
  "remoteMethod1", "remotePort1", "remoteMethod2", "remotePort2",
  "remoteContact", "remoteRemark", "remoteUpdatedAt", "updatedAt"
)
VALUES
  ('SH001', 'C001', '稻香-尖沙咀店', 'Rice Grain Restaurant - Tsim Sha Tsui',
   '香港尖沙咀彌敦道63號', '陳生', '+852 2123 4567',
   'HK', 22.2988, 114.1722, true,
   'HKT', '2027-03-31 00:00:00+00', true, '112.120.34.30',
   'TeamViewer', 5938, 'AnyDesk', 7070,
   '陳生 / +852 9123 4567',
   E'XT800: 9958109\ntv: 350669769（上八達通數）\nAD: 539775413（經理XP機，要客人接受，上八達通數）',
   '2026-09-23 09:17:13+00', now()),
  ('SH002', 'C001', '稻香-旺角店', 'Rice Grain Restaurant - Mong Kok',
   '香港旺角西洋菜南街1號', '黃小姐', '+852 2234 5678',
   'HK', 22.3193, 114.1694, false,
   'HGC', '2027-06-30 00:00:00+00', false, NULL,
   'TeamViewer', 5938, NULL, NULL,
   NULL, NULL, NULL, now()),
  ('SH003', 'C002', '海港-澳門店', 'Harbour Restaurant - Macau',
   '澳門新口岸友誼大馬路', '李生', '+853 2871 1234',
   'MO', 22.1936, 113.5439, true,
   'CTM', '2027-05-31 00:00:00+00', true, '202.86.12.40',
   'TeamViewer', 5938, 'RustDesk', 21118,
   '李生 / +853 6612 3456', '收銀機在二樓機房', '2026-11-02 03:20:00+00', now())
ON CONFLICT ("shopCode") DO UPDATE
SET "clientCode" = EXCLUDED."clientCode", "name" = EXCLUDED."name",
    "nameEn" = EXCLUDED."nameEn", "address" = EXCLUDED."address",
    "contact" = EXCLUDED."contact", "tel" = EXCLUDED."tel",
    "region" = EXCLUDED."region", "lat" = EXCLUDED."lat", "lng" = EXCLUDED."lng",
    "maActive" = EXCLUDED."maActive",
    "broadbandCompany" = EXCLUDED."broadbandCompany", "broadbandExpiry" = EXCLUDED."broadbandExpiry",
    "fixedIp" = EXCLUDED."fixedIp", "currentIp" = EXCLUDED."currentIp",
    "remoteMethod1" = EXCLUDED."remoteMethod1", "remotePort1" = EXCLUDED."remotePort1",
    "remoteMethod2" = EXCLUDED."remoteMethod2", "remotePort2" = EXCLUDED."remotePort2",
    "remoteContact" = EXCLUDED."remoteContact", "remoteRemark" = EXCLUDED."remoteRemark",
    "remoteUpdatedAt" = EXCLUDED."remoteUpdatedAt",
    "updatedAt" = now();

-- 迁移时按旧 company 回填的临时客户（CL-xxxx）在门店重新指向正式客户后清理
DELETE FROM "li_client" c
WHERE c."clientCode" LIKE 'CL-%'
  AND NOT EXISTS (SELECT 1 FROM "li_shop" s WHERE s."clientCode" = c."clientCode");

INSERT INTO "li_job" (
  "jobId", "jobNo", "type", "status", "staffJobStatus", "priority", "problem",
  "maintenanceType", "maintenanceNote", "maintenanceAt", "expectedArriveAt",
  "assigneeId", "shopCode", "createdAt", "updatedAt"
)
VALUES
  ('J2026-90001', '2612-90001', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'URGENT',
   '收銀機無法開機，螢幕黑屏', '人工及零件', '客戶反映早上開始',
   '2026-12-20 02:00:00+00', NULL, '1000001', 'SH001', now(), now()),
  ('J2026-90002', '2612-90002', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'NORMAL',
   '廚房印機漏紙', '只包人工', NULL, NULL,
   '2026-12-16 08:00:00+00', '1000001', 'SH002', now(), now()),
  ('J2026-91001', '2612-91001', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'URGENT',
   '收銀機觸控失靈，無法落單', '人工及零件', '繁忙時段觸控無反應',
   '2026-12-19 02:00:00+00', NULL, '0001234', 'SH001', now(), now()),
  ('J2026-91002', '2612-91002', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'NORMAL',
   '廳面印機打印字跡模糊', '只包人工', NULL, NULL,
   '2026-12-19 06:00:00+00', '0001234', 'SH002', now(), now()),
  ('J2026-91003', '2612-91003', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'NORMAL',
   '廚房印機連續卡紙', '人工及零件', NULL, NULL,
   '2026-12-18 02:30:00+00', '0001234', 'SH003', now(), now()),
  ('J2026-91004', '2612-91004', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'URGENT',
   '收銀機反覆自動重啟', '人工及零件', '懷疑電源問題',
   '2026-12-20 02:00:00+00', NULL, '0001234', 'SH001', now(), now()),
  ('J2026-91005', '2612-91005', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'NORMAL',
   '打印機不出紙，紅燈閃爍', '只包人工', NULL, NULL,
   '2026-12-20 06:00:00+00', '0001234', 'SH002', now(), now()),
  ('J2026-91006', '2612-91006', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'NORMAL',
   '收銀機網絡連接間歇斷線', '人工及零件', NULL, NULL,
   '2026-12-21 02:00:00+00', '0001234', 'SH003', now(), now()),
  ('J2026-91007', '2612-91007', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'NORMAL',
   '輕觸電腦開機緩慢', '只包人工', NULL, NULL,
   '2026-12-21 06:00:00+00', '0001234', 'SH001', now(), now()),
  ('J2026-91008', '2612-91008', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'URGENT',
   '廚房印機完全無法打印', '人工及零件', '廚房出單受阻',
   '2026-12-22 02:00:00+00', NULL, '0001234', 'SH002', now(), now()),
  ('J2026-91009', '2612-91009', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'NORMAL',
   '螢幕顯示異常，出現花屏', '人工及零件', NULL, NULL,
   '2026-12-22 06:00:00+00', '0001234', 'SH003', now(), now()),
  ('J2026-91010', '2612-91010', 'FIELD_SUPPORT', 'OPEN', 'PENDING', 'NORMAL',
   '收銀機錢箱無法彈出', '只包人工', NULL, NULL,
   '2026-12-23 02:00:00+00', '0001234', 'SH001', now(), now())
ON CONFLICT ("jobId") DO NOTHING;

-- 发号器只向前推进，绝不回拨（回拨会导致 jobId 主键冲突 → 409000）
SELECT setval(
  'li_job_seq',
  GREATEST((SELECT last_value FROM li_job_seq), 1000),
  true
);

-- 设备分类（PRD §4.1：輕觸電腦 / 廳面印機 / 廚房印機）
INSERT INTO "li_equipment_type" ("code", "nameZh", "nameEn", "sortOrder", "updatedAt")
VALUES
  ('TOUCH_PC', '輕觸電腦', 'Touch Terminal', 10, now()),
  ('HALL_PRINTER', '廳面印機', 'Hall Printer', 20, now()),
  ('KITCHEN_PRINTER', '廚房印機', 'Kitchen Printer', 30, now())
ON CONFLICT ("code") DO UPDATE
SET "nameZh" = EXCLUDED."nameZh", "nameEn" = EXCLUDED."nameEn",
    "sortOrder" = EXCLUDED."sortOrder", "updatedAt" = now();

-- 型号与零件（PRD §4.4 演示数据）
INSERT INTO "li_model" ("code", "nameZh", "nameEn", "brand", "equipmentTypeCode", "warrantyScope", "updatedAt")
VALUES
  ('PP-9755W', '15.6 吋輕觸電腦', 'FEC PP-9755W 15.6-inch Terminal', 'FEC', 'TOUCH_PC', 'PARTS_AND_LABOUR', now()),
  ('TM-T88', '熱感票據印機', 'Epson TM-T88 Thermal Printer', 'Epson', 'HALL_PRINTER', 'PARTS_AND_LABOUR', now()),
  ('XD7R', '廚房印機', 'Kitchen Printer XD7R', 'Seito', 'KITCHEN_PRINTER', 'LABOUR_ONLY', now())
ON CONFLICT ("code") DO UPDATE
SET "nameZh" = EXCLUDED."nameZh", "nameEn" = EXCLUDED."nameEn",
    "equipmentTypeCode" = EXCLUDED."equipmentTypeCode",
    "warrantyScope" = EXCLUDED."warrantyScope", "updatedAt" = now();

-- 門店登记设备（PRD §4.1 演示数据：SH001 四台，含一台 Seito 借机）
INSERT INTO "li_device" (
  "id", "sn", "shopCode", "modelCode", "warrantyScope", "equipmentStatus", "status",
  "warrantyStart", "warrantyEnd",
  "currentWarrantyScope", "currentWarrantyStart", "currentWarrantyEnd",
  "location", "locationAdditional", "deliveredAt", "startUseDate", "remark", "updatedAt"
)
VALUES
  ('DEV-SH001-01', 'PP975500W003260043', 'SH001', 'PP-9755W', 'PARTS_AND_LABOUR', 'CUSTOMER', 'IN_USE',
   '2026-01-01 00:00:00+00', '2027-12-31 00:00:00+00',
   'PARTS_AND_LABOUR', '2026-01-01 00:00:00+00', '2027-12-31 00:00:00+00',
   '前台收銀位', '收銀台 1 號機', '2026-01-10 00:00:00+00', '2026-01-15 00:00:00+00', NULL, now()),
  ('DEV-SH001-02', 'PP975500W003260044', 'SH001', 'PP-9755W', 'PARTS_AND_LABOUR', 'CUSTOMER', 'IN_USE',
   '2026-03-01 00:00:00+00', '2027-02-28 00:00:00+00',
   'PARTS_AND_LABOUR', '2026-03-01 00:00:00+00', '2027-02-28 00:00:00+00',
   '二樓收銀位', '收銀台 2 號機', '2026-03-05 00:00:00+00', '2026-03-10 00:00:00+00', NULL, now()),
  ('DEV-SH001-03', 'XD7R005035', 'SH001', 'XD7R', 'LABOUR_ONLY', 'CUSTOMER', 'IN_USE',
   NULL, NULL,
   'LABOUR_ONLY', NULL, NULL,
   '廚房出餐口', '廚房 A 區', '2026-01-10 00:00:00+00', '2026-01-15 00:00:00+00', '出餐口第一台', now()),
  ('DEV-SH001-04', 'TMT88001234', 'SH001', 'TM-T88', 'PARTS_AND_LABOUR', 'SEITO_EQUIPMENT', 'ON_LOAN',
   NULL, NULL,
   'PARTS_AND_LABOUR', NULL, NULL,
   '前台', NULL, '2026-10-25 00:00:00+00', '2026-11-01 00:00:00+00', 'Seito 借機', now()),
  ('DEV-SH002-01', 'TMT88005678', 'SH002', 'TM-T88', 'LABOUR_ONLY', 'CUSTOMER', 'IN_USE',
   NULL, NULL,
   'LABOUR_ONLY', NULL, NULL,
   '收銀台', NULL, '2026-05-15 00:00:00+00', '2026-05-20 00:00:00+00', NULL, now()),
  ('DEV-SH002-02', 'XD7R009999', 'SH002', 'XD7R', 'LABOUR_ONLY', 'CUSTOMER', 'UNDER_REPAIR',
   NULL, NULL,
   'LABOUR_ONLY', NULL, NULL,
   '廚房', '廚房 B 區', '2026-05-15 00:00:00+00', '2026-05-20 00:00:00+00', '待維修', now()),
  ('DEV-SH003-01', 'PP975500W009999', 'SH003', 'PP-9755W', 'PARTS_AND_LABOUR', 'CUSTOMER', 'IN_USE',
   '2026-06-01 00:00:00+00', '2027-05-31 00:00:00+00',
   'PARTS_AND_LABOUR', '2026-06-01 00:00:00+00', '2027-05-31 00:00:00+00',
   '收銀台', NULL, '2026-05-28 00:00:00+00', '2026-06-05 00:00:00+00', NULL, now())
ON CONFLICT ("sn") DO UPDATE
SET "id" = EXCLUDED."id", "shopCode" = EXCLUDED."shopCode",
    "modelCode" = EXCLUDED."modelCode", "warrantyScope" = EXCLUDED."warrantyScope",
    "equipmentStatus" = EXCLUDED."equipmentStatus", "status" = EXCLUDED."status",
    "warrantyStart" = EXCLUDED."warrantyStart", "warrantyEnd" = EXCLUDED."warrantyEnd",
    "currentWarrantyScope" = EXCLUDED."currentWarrantyScope",
    "currentWarrantyStart" = EXCLUDED."currentWarrantyStart",
    "currentWarrantyEnd" = EXCLUDED."currentWarrantyEnd",
    "location" = EXCLUDED."location", "locationAdditional" = EXCLUDED."locationAdditional",
    "deliveredAt" = EXCLUDED."deliveredAt", "startUseDate" = EXCLUDED."startUseDate",
    "remark" = EXCLUDED."remark", "updatedAt" = now();

-- 维修单（目录 + SR 明细 + 机器行）
-- 7 台设备 × 8 条记录 = 56 张 SR，每台设备 8 条，用于验证 P08「最近 5 次」截断
CREATE TEMP TABLE seed_sr_rows (
  "srNo" TEXT,
  "deviceSn" TEXT,
  "staffId" TEXT,
  "repairedAt" TIMESTAMP,
  "jobId" TEXT,
  "problem" TEXT,
  "problemSet" TEXT,
  "problemCause" TEXT,
  "solution" TEXT,
  "remark" TEXT
);

INSERT INTO seed_sr_rows
SELECT
  'SR' || (300000 + (d."dIdx" - 1) * 8 + t."tIdx")::text,
  d."sn",
  t."staffId",
  t."repairedAt",
  t."jobId",
  d."problem",
  t."problemSet",
  t."problemCause",
  t."solution",
  t."remark"
FROM (VALUES
  ('PP975500W003260043', 1, '收銀機無法開機'),
  ('PP975500W003260044', 2, '螢幕觸控失靈'),
  ('XD7R005035',         3, '廚房印機卡紙'),
  ('TMT88001234',        4, '打印機不出紙'),
  ('TMT88005678',        5, '打印字跡模糊'),
  ('XD7R009999',         6, '電源指示燈不亮'),
  ('PP975500W009999',    7, '收銀機反覆重啟')
) AS d("sn", "dIdx", "problem")
CROSS JOIN (VALUES
  (1, '2026-12-10 03:20:00+00'::timestamp, '1000001', 'J2026-90001', '電源模組', '電源板老化', '更換電源板並測試', '已恢復正常'),
  (2, '2026-09-18 06:45:00+00'::timestamp, '1000002', 'J2026-90002', '觸控面板', '排線鬆脫', '重新插拔排線', '待觀察'),
  (3, '2026-06-05 01:10:00+00'::timestamp, '0001018', NULL,          '送紙模組', '滾輪磨損', '更換送紙滾輪', '客戶已簽收'),
  (4, '2026-03-12 02:30:00+00'::timestamp, '1000001', 'J2026-90001', '電源模組', '電容老化', '更換電源模組', '已恢復正常'),
  (5, '2025-12-08 05:10:00+00'::timestamp, '1000002', 'J2026-90002', '送紙模組', '滾輪磨損', '更換送紙滾輪', '待觀察'),
  (6, '2025-09-15 08:40:00+00'::timestamp, '0001018', NULL,          '觸控面板', '排線鬆脫', '重新插拔排線', '客戶已簽收'),
  (7, '2025-06-10 01:20:00+00'::timestamp, '1000001', NULL,          '網絡模組', '網線接口鬆動', '更換網線接口', '已恢復正常'),
  (8, '2025-03-05 06:00:00+00'::timestamp, '1000002', 'J2026-90001', '電源模組', '散熱不良', '清理散熱風扇', '待觀察')
) AS t("tIdx", "repairedAt", "staffId", "jobId", "problemSet", "problemCause", "solution", "remark");

-- 目录表
INSERT INTO "li_service_record" ("recordNo", "type", "jobId", "shopCode", "clientCode", "staffId", "createdAt", "updatedAt")
SELECT r."srNo", 'SR', r."jobId", d."shopCode", s."clientCode", r."staffId", r."repairedAt", now()
FROM seed_sr_rows r
JOIN "li_device" d ON d."sn" = r."deviceSn"
JOIN "li_shop" s ON s."shopCode" = d."shopCode"
ON CONFLICT ("recordNo") DO UPDATE
SET "type" = EXCLUDED."type", "jobId" = EXCLUDED."jobId",
    "shopCode" = EXCLUDED."shopCode", "clientCode" = EXCLUDED."clientCode",
    "staffId" = EXCLUDED."staffId", "updatedAt" = now();

-- 机器行
INSERT INTO "li_service_record_device" (
  "id", "recordNo", "ownership", "action", "modelNo", "serialNo",
  "problem", "problemSet", "problemCause", "solution", "problemRemark",
  "status", "line", "createdAt"
)
SELECT
  'SEED-' || r."srNo", r."srNo", 'CUSTOMER', 'NONE', d."modelCode", r."deviceSn",
  r."problem", r."problemSet", r."problemCause", r."solution", r."remark",
  'COMPLETED', 1, r."repairedAt"
FROM seed_sr_rows r
JOIN "li_device" d ON d."sn" = r."deviceSn"
ON CONFLICT ("id") DO UPDATE
SET "modelNo" = EXCLUDED."modelNo", "serialNo" = EXCLUDED."serialNo",
    "problem" = EXCLUDED."problem", "problemSet" = EXCLUDED."problemSet",
    "problemCause" = EXCLUDED."problemCause", "solution" = EXCLUDED."solution",
    "problemRemark" = EXCLUDED."problemRemark", "status" = EXCLUDED."status";

-- SR 明细：到场 = 离场前 1 小时；单级问题/方案由设备行汇总
INSERT INTO "li_sr" ("recordNo", "serviceDate", "arrivalAt", "departureAt", "problem", "solution", "totalAmount", "createdAt", "updatedAt")
SELECT
  d."recordNo", min(d."createdAt")::date, min(d."createdAt") - interval '1 hour', max(d."createdAt"),
  string_agg(DISTINCT d."problem", '；'), string_agg(DISTINCT d."solution", '；'),
  0, min(d."createdAt"), now()
FROM "li_service_record_device" d
JOIN seed_sr_rows r ON r."srNo" = d."recordNo"
GROUP BY d."recordNo"
ON CONFLICT ("recordNo") DO UPDATE
SET "serviceDate" = EXCLUDED."serviceDate", "arrivalAt" = EXCLUDED."arrivalAt",
    "departureAt" = EXCLUDED."departureAt", "problem" = EXCLUDED."problem",
    "solution" = EXCLUDED."solution", "updatedAt" = now();

-- 演示数据：SR300001 带送貨單、收款、签署、意见调查与办公室字段
UPDATE "li_sr"
SET "deliveryNoteNo" = 'DN300001', "paymentMethod" = 'CASH', "paymentReceived" = true,
    "partsReturned" = true, "signerName" = '陳先生', "signerRole" = '店長',
    "signedAt" = "departureAt",
    "surveyStaffPerformance" = 5, "surveyStaffAttitude" = 5,
    "surveyContactName" = '陳先生', "surveyContactTel" = '+852 2123 4567',
    "surveyComments" = '服務很好',
    "handledBy" = '1000001', "inputBy" = '1000001',
    "checkedBy" = '1000002', "reviewedBy" = '0001018'
WHERE "recordNo" = 'SR300001';

-- 特别费用（整单维度）
INSERT INTO "li_service_record_fee" ("id", "recordNo", "type", "amount", "currency", "remark")
VALUES
  ('SEED-FEE-001', 'SR300001', 'TRANSPORT', 1000.00, 'HKD', '運輸費'),
  ('SEED-FEE-002', 'SR300001', 'LOAN', 2000.00, 'HKD', '借機費')
ON CONFLICT ("id") DO UPDATE
SET "type" = EXCLUDED."type", "amount" = EXCLUDED."amount",
    "currency" = EXCLUDED."currency", "remark" = EXCLUDED."remark";

DROP TABLE seed_sr_rows;

INSERT INTO "li_part" (
  "code", "nameZh", "nameEn", "stock", "minStock", "maxStock",
  "price", "cost", "maxDiscount", "currency", "iconUrl", "status", "updatedAt"
)
VALUES
  ('PART-001', '打印頭', 'Print Head', 12, 8, 30, 680.00, 420.00, 10.00, 'HKD', '/static/seed/parts/print-head.svg', 'ACTIVE', now()),
  ('PART-002', '送紙滾輪', 'Paper Feed Roller', 5, 6, 20, 180.00, 95.00, 5.00, 'HKD', '/static/seed/parts/feed-roller.svg', 'ACTIVE', now()),
  ('PART-003', '電源板', 'Power Board', 3, 2, 10, 1250.00, 800.00, 8.00, 'HKD', '/static/seed/parts/power-board.svg', 'ACTIVE', now()),
  ('PART-004', '感應器', 'Sensor', 20, 15, 50, 95.00, 40.00, 0.00, 'HKD', '/static/seed/parts/sensor.svg', 'ACTIVE', now()),
  ('PART-005', '收銀機電池', 'POS Battery', 1, 4, 15, 320.00, 180.00, 5.00, 'HKD', '/static/seed/parts/battery.svg', 'ACTIVE', now())
ON CONFLICT ("code") DO UPDATE
SET "stock" = EXCLUDED."stock", "minStock" = EXCLUDED."minStock",
    "price" = EXCLUDED."price", "iconUrl" = EXCLUDED."iconUrl", "updatedAt" = now();

INSERT INTO "li_part_model" ("partCode", "modelCode")
VALUES
  ('PART-001', 'TM-T88'),
  ('PART-002', 'TM-T88'),
  ('PART-003', 'PP-9755W'),
  ('PART-004', 'PP-9755W'),
  ('PART-004', 'XD7R'),
  ('PART-005', 'PP-9755W')
ON CONFLICT ("partCode", "modelCode") DO NOTHING;

-- 演示数据：SR300001 用了 1 块电源板（PRD P19/P20 的零件明细）
INSERT INTO "li_service_record_part" ("id", "recordNo", "deviceId", "partsName", "partCode", "qty", "unitPrice", "amount", "category")
VALUES ('SEED-PART-001', 'SR300001', 'SEED-SR300001', '電源板', 'PART-003', 1, 1250.00, 1250.00, 'PART')
ON CONFLICT ("id") DO UPDATE
SET "partsName" = EXCLUDED."partsName", "partCode" = EXCLUDED."partCode",
    "qty" = EXCLUDED."qty", "unitPrice" = EXCLUDED."unitPrice",
    "amount" = EXCLUDED."amount", "category" = EXCLUDED."category";

-- 合计 = 零件 + 特别费用（演示用固定值：1250 + 1000 + 2000）
UPDATE "li_sr" SET "totalAmount" = 4250.00 WHERE "recordNo" = 'SR300001';
