-- 大陆维修服务特别收费表（China - Per Call Charge_2018Jan_V2.pdf）
-- 生效：2018-01-01；币种 CNY；适用：中国内地
-- 时段窗口（同一枚举，不同类别的窗口不同，详见 docs/per-call-charge-rate.md）：
--   ON_SITE_LABOR  OFFICE = Mon-Sat 10:00-18:00（不含周日及法定假期）
--                  NON_OFFICE = Mon-Sat 06:00-10:00 & 18:00-22:00；周日及法定假期 06:00-22:00
--                  MIDNIGHT = 所有日子 22:00-06:00
--   REMOTE         OFFICE = Mon-Sat 09:00-18:00；NON_OFFICE = Mon-Sat 18:00-22:00 及周日/法定假期 09:00-22:00
--                  MIDNIGHT = 所有日子 22:00-09:00
INSERT INTO "li_app_per_call_charge_rate"
  ("region","currency","category","timeBand","area","deviceClass","unit","amount","minQty","minAmount","note","effectiveFrom")
VALUES
-- 现场维修人工费（每小时，最低计费时长/金额）
('CN','CNY','ON_SITE_LABOR','OFFICE','CORE4',NULL,'HOUR',450.00,2,NULL,'深圳/广州/上海/北京；以维修员到场开始计算',DATE '2018-01-01'),
('CN','CNY','ON_SITE_LABOR','OFFICE','GUANGDONG',NULL,'HOUR',450.00,3,NULL,'广东省；需另加交通费及住宿',DATE '2018-01-01'),
('CN','CNY','ON_SITE_LABOR','OFFICE','OTHER',NULL,'HOUR',450.00,NULL,1800.00,'其它地区；需另加交通费及住宿',DATE '2018-01-01'),
('CN','CNY','ON_SITE_LABOR','NON_OFFICE','CORE4',NULL,'HOUR',650.00,2,NULL,'深圳/广州/上海/北京',DATE '2018-01-01'),
('CN','CNY','ON_SITE_LABOR','NON_OFFICE','GUANGDONG',NULL,'HOUR',650.00,3,NULL,'广东省；需另加交通费及住宿',DATE '2018-01-01'),
('CN','CNY','ON_SITE_LABOR','NON_OFFICE','OTHER',NULL,'HOUR',650.00,NULL,1800.00,'其它地区；需另加交通费及住宿',DATE '2018-01-01'),
('CN','CNY','ON_SITE_LABOR','MIDNIGHT','CORE4',NULL,'HOUR',750.00,2,NULL,'深圳/广州/上海/北京；深宵 22:00-06:00',DATE '2018-01-01'),
('CN','CNY','ON_SITE_LABOR','MIDNIGHT','GUANGDONG',NULL,'HOUR',750.00,3,NULL,'广东省；需另加交通费及住宿',DATE '2018-01-01'),
('CN','CNY','ON_SITE_LABOR','MIDNIGHT','OTHER',NULL,'HOUR',750.00,NULL,1800.00,'其它地区；需另加交通费及住宿',DATE '2018-01-01'),
-- 遥距维修（每个问题 / 电话支援计一次）
('CN','CNY','REMOTE','OFFICE',NULL,NULL,'CALL',500.00,NULL,NULL,'Mon-Sat 09:00-18:00，法定假期除外',DATE '2018-01-01'),
('CN','CNY','REMOTE','NON_OFFICE',NULL,NULL,'CALL',750.00,NULL,NULL,'Mon-Sat 18:00-22:00；周日及法定假期 09:00-22:00',DATE '2018-01-01'),
('CN','CNY','REMOTE','MIDNIGHT',NULL,NULL,'CALL',1000.00,NULL,NULL,'所有日子 22:00-09:00',DATE '2018-01-01'),
-- 借机（每件，由借机日起三星期；续借按每三星期计）
('CN','CNY','LOAN',NULL,NULL,'MAIN','3W',2500.00,NULL,NULL,'主机；三星期为一期，续借同样按三星期计',DATE '2018-01-01'),
('CN','CNY','LOAN',NULL,NULL,'TOUCH_PC','3W',1500.00,NULL,NULL,'轻触式点菜机及普通计算机',DATE '2018-01-01'),
('CN','CNY','LOAN',NULL,NULL,'PRINTER_OTHER','3W',500.00,NULL,NULL,'印机及其它硬件',DATE '2018-01-01'),
-- 借机运费（来回）
('CN','CNY','TRANSPORT',NULL,NULL,NULL,'TRIP',300.00,NULL,NULL,'借机运费，来回各 150',DATE '2018-01-01'),
-- 硬件维修人工费（每件；同时作为检查费，客户取消维修亦须缴付）
('CN','CNY','HARDWARE_REPAIR',NULL,NULL,'MAIN','PIECE',500.00,NULL,NULL,'主机',DATE '2018-01-01'),
('CN','CNY','HARDWARE_REPAIR',NULL,NULL,'TOUCH_PC','PIECE',350.00,NULL,NULL,'轻触式点菜机及普通计算机',DATE '2018-01-01'),
('CN','CNY','HARDWARE_REPAIR',NULL,NULL,'PRINTER_OTHER','PIECE',250.00,NULL,NULL,'印机及其它硬件',DATE '2018-01-01'),
-- 收机费 / 送机费
('CN','CNY','COLLECT_FEE',NULL,NULL,NULL,'PIECE',150.00,NULL,NULL,'收机费：不能现场完成需取走维修',DATE '2018-01-01'),
('CN','CNY','DELIVERY_FEE',NULL,NULL,NULL,'PIECE',150.00,NULL,NULL,'送机费：送回已维修硬件及现场安装',DATE '2018-01-01'),
-- 检查费（每件；客户取消维修亦须缴付）
-- 金额与上面的硬件维修人工费相同，但独立成 category：业务查价、App 开费用项都要能按名取到。
-- 调价时两组必须一起改（没有约束能保证两边一致）
('CN','CNY','INSPECTION_FEE',NULL,NULL,'MAIN','PIECE',500.00,NULL,NULL,'检查费：客户取消维修亦须缴付',DATE '2018-01-01'),
('CN','CNY','INSPECTION_FEE',NULL,NULL,'TOUCH_PC','PIECE',350.00,NULL,NULL,'检查费：客户取消维修亦须缴付',DATE '2018-01-01'),
('CN','CNY','INSPECTION_FEE',NULL,NULL,'PRINTER_OTHER','PIECE',250.00,NULL,NULL,'检查费：客户取消维修亦须缴付',DATE '2018-01-01'),
-- 零件加价规则（非保养价 = 保养价 +30%）
('CN','CNY','PARTS_SURCHARGE',NULL,NULL,NULL,'PERCENT',30.00,NULL,NULL,'非保养零件价 = 保养价 +30%',DATE '2018-01-01')
-- 同一 (自然键, effectiveFrom) 重跑 = 修正录入错误（覆盖金额/单位/下限/备注）；
-- 真正「改价」是新增一行新 effectiveFrom，并把旧行 effectiveTo 填成新价生效前一天
ON CONFLICT ("region","currency","category","timeBand","area","deviceClass","effectiveFrom")
DO UPDATE SET
  "unit"      = EXCLUDED."unit",
  "amount"    = EXCLUDED."amount",
  "minQty"    = EXCLUDED."minQty",
  "minAmount" = EXCLUDED."minAmount",
  "note"      = EXCLUDED."note";
