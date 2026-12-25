-- 种子数据：深圳世通公司 → 广州办事处
-- 仅用于本地开发库；不改旧表结构，可重复执行（ON CONFLICT DO NOTHING）

BEGIN;

-- 客户
INSERT INTO li_client (
  code, type, status, name1, name2, bill_name, ma_name,
  tel, email, address1, address2, address3,
  country, region, install_date, contact_date, remarks
) VALUES (
  'C93001', 'C', 'N', '深圳世通公司', 'Shenzhen Seito Company', '深圳世通公司', '深圳世通公司',
  '0755-8888 6600', 'service@seito-gz.example', NULL, NULL, NULL,
  'CHA', NULL, '2024-03-01', '2026-12-01', '种子客户：广州办事处所属公司'
) ON CONFLICT (code) DO NOTHING;

-- 保养状态（no_ma 分类联调）：保养合同，到期 2027-12-31
UPDATE li_client
SET warranty_type = 'SH', warranty_end_date = '2027-12-31'
WHERE code = 'C93001';

-- 门店
INSERT INTO li_client (
  code, type, status, office_code, name1, name2, bill_name,
  tel, email, address1, address2, address3,
  country, region, install_date, contact_date, remarks
) VALUES (
  'S93001', 'S', 'N', 'C93001', '广州办事处', 'Guangzhou Office', '深圳世通公司',
  '020-8888 1234', 'gz-office@seito-gz.example',
  '广州市天河区天汇LOFT创意园', NULL, NULL,
  'CHA', NULL, '2024-03-15', '2026-12-01',
  '种子门店：前台 1 台收银机、2 台打印机、1 台 KDS、1 台办公电脑'
) ON CONFLICT (code) DO NOTHING;

UPDATE li_client
SET warranty_type = 'SH', warranty_end_date = '2027-12-31'
WHERE code = 'S93001';

-- 硬件（li_item）
INSERT INTO li_item (
  key_code, serial_num, model_code, status, item_type, provided_by,
  client_code, date_in_office, date_out_stock, remarks
) VALUES
  ('00930001', 'SEITOGZPOS001', 'I1126', 'IU', 'SA', 'SE', 'S93001', '2024-03-10', '2024-03-15', '前台收银机'),
  ('00930002', 'SEITOGZPRN001', 'I1118', 'IU', 'SA', 'SE', 'S93001', '2024-03-10', '2024-03-15', '前台小票打印机'),
  ('00930003', 'SEITOGZPRN002', 'I1513', 'IU', 'SA', 'SE', 'S93001', '2024-03-10', '2024-03-15', '厨房打印机'),
  ('00930004', 'SEITOGZKD001', 'S1200', 'IU', 'SA', 'SE', 'S93001', '2024-03-10', '2024-03-15', '厨房 KDS 显示屏'),
  ('00930005', 'GZOFFICE-PC01', 'E0003', 'IU', 'SA', 'CL', 'S93001', '2024-03-15', '2024-03-15', '客户自备办公电脑')
ON CONFLICT (key_code) DO NOTHING;

-- 门店硬件关联（li_client_hardware）
INSERT INTO li_client_hardware (
  client_code, item_key_code, delivery_date, start_use_date,
  warranty_start, warranty_end, warranty_type, provided_by,
  current_warranty_start, current_warranty_end, current_warranty_type,
  verify, remark
) VALUES
  ('S93001', '00930001', '2024-03-15', '2024-03-15', '2024-03-15', '2027-03-14', 'LP', 'SE', '2024-03-15', '2027-03-14', 'LP', true, '含人工及零件'),
  ('S93001', '00930002', '2024-03-15', '2024-03-15', '2024-03-15', '2027-03-14', 'LP', 'SE', '2024-03-15', '2027-03-14', 'LP', true, '含人工及零件'),
  ('S93001', '00930003', '2024-03-15', '2024-03-15', '2024-03-15', '2027-03-14', 'LO', 'SE', '2024-03-15', '2027-03-14', 'LO', true, '只包人工'),
  ('S93001', '00930004', '2024-03-15', '2024-03-15', '2024-03-15', '2027-03-14', 'LO', 'SE', '2024-03-15', '2027-03-14', 'LO', true, '只包人工'),
  ('S93001', '00930005', '2024-03-15', '2024-03-15', NULL, NULL, 'NO', 'CL', NULL, NULL, 'NO', false, '客户自备设备，无保养')
ON CONFLICT (client_code, item_key_code) DO NOTHING;

-- 工单（li_job_order）
INSERT INTO li_job_order (
  job_number, create_staff, create_time, last_modify_by, job_type,
  client_code, contact, tel, problem, action_type, act_staff,
  arr_est_time, status, urgent, closed_by, closed_on, job_priority
) VALUES
  ('2612-90001', '0001018', '2026-11-03 09:15:00', '0001018', 'SC', 'S93001', '陈经理', '020-8888 1234',
   '前台收银机无法开机，电源灯不亮', 'ON', '0001018', '2026-11-03 11:00:00', 'C', false, '0001018', '2026-11-03 12:05:00', 1),
  ('2612-90002', '0001018', '2026-11-18 14:20:00', '0001018', 'SC', 'S93001', '陈经理', '020-8888 1234',
   '前台小票打印机打印模糊，字迹缺行', 'ON', '0001018', '2026-11-18 16:00:00', 'C', false, '0001018', '2026-11-18 16:45:00', 1),
  ('2612-90003', '0001018', '2026-12-02 10:05:00', '0001018', 'SC', 'S93001', '陈经理', '020-8888 1234',
   '厨房打印机不出纸，进纸时有异响', 'ON', '0001018', '2026-12-02 11:30:00', 'C', false, '0001018', '2026-12-02 12:20:00', 1),
  ('2612-90004', '0001018', '2026-12-10 15:40:00', '0001018', 'SC', 'S93001', '陈经理', '020-8888 1234',
   '厨房 KDS 屏幕黑屏，无法显示订单', 'ON', '0001018', '2026-12-10 17:00:00', 'C', true, '0001018', '2026-12-10 17:50:00', 1),
  ('2612-90005', '0001018', '2026-12-16 09:30:00', '0001018', 'SC', 'S93001', '陈经理', '020-8888 1234',
   '办公电脑无法连接网络，收银系统打不开', 'ON', '0001018', '2026-12-16 11:00:00', 'C', false, '0001018', '2026-12-16 11:40:00', 1)
ON CONFLICT (job_number) DO NOTHING;

-- 维修单（li_service_record）
INSERT INTO li_service_record (
  sr_number, job_number, client_code, create_staff, handle_staff,
  arr_datetime, dept_datetime, create_datetime, job_create_staff, job_create_datetime,
  approval, charge_type, charge_hours, charge_amt, part_total,
  pay_received, remark
) VALUES
  ('SR930001', '2612-90001', 'S93001', '0001018', '0001018',
   '2026-11-03 11:05:00', '2026-11-03 12:00:00', '2026-11-03 12:05:00', '0001018', '2026-11-03 09:15:00',
   'NO', 'HR', 1, 680, 0, false, '检查电源模块损坏，更换后开机测试正常'),
  ('SR930002', '2612-90002', 'S93001', '0001018', '0001018',
   '2026-11-18 16:05:00', '2026-11-18 16:40:00', '2026-11-18 16:45:00', '0001018', '2026-11-18 14:20:00',
   'NO', 'HR', 1, 450, 0, false, '清洁打印头并调整打印间隙，连续打印 30 张正常'),
  ('SR930003', '2612-90003', 'S93001', '0001018', '0001018',
   '2026-12-02 11:35:00', '2026-12-02 12:15:00', '2026-12-02 12:20:00', '0001018', '2026-12-02 10:05:00',
   'NO', 'HR', 1, 520, 0, false, '进纸传感器积尘，清洁并更换压纸轮后恢复正常'),
  ('SR930004', '2612-90004', 'S93001', '0001018', '0001018',
   '2026-12-10 17:05:00', '2026-12-10 17:45:00', '2026-12-10 17:50:00', '0001018', '2026-12-10 15:40:00',
   'PA', 'HR', 1, 380, 0, false, 'HDMI 线松动，重新插紧并更换电源适配器，显示恢复'),
  ('SR930005', '2612-90005', 'S93001', '0001018', '0001018',
   '2026-12-16 11:05:00', '2026-12-16 11:35:00', '2026-12-16 11:40:00', '0001018', '2026-12-16 09:30:00',
   'NO', 'HR', 1, 300, 0, false, '重装网卡驱动并设置固定 IP，网络与收银系统恢复')
ON CONFLICT (sr_number) DO NOTHING;

-- 维修单问题（li_service_record_problem）
INSERT INTO li_service_record_problem (
  sr_number, code, model_num, serial_num, problem_item, problem_cause,
  problem_set, item_key_code, remark, line, incentive_type
) VALUES
  ('SR930001', '00930001', 'I1126', 'SEITOGZPOS001', 'PB000008', 'PC000003', 'PS000003', '00930001', '电源模块损坏，更换后正常', 1, 'PR'),
  ('SR930002', '00930002', 'I1118', 'SEITOGZPRN001', 'PB000041', 'PC000009', 'PS000007', '00930002', '打印头积尘，清洁并调整间隙', 1, 'PR'),
  ('SR930003', '00930003', 'I1513', 'SEITOGZPRN002', 'PB000042', 'PC000003', 'PS000007', '00930003', '进纸传感器及压纸轮磨损', 1, 'PR'),
  ('SR930004', '00930004', 'S1200', 'SEITOGZKD001', 'PB000024', 'PC000008', 'PS000003', '00930004', 'HDMI 线松动，电源适配器老化', 1, 'PR'),
  ('SR930005', '00930005', 'E0003', 'GZOFFICE-PC01', 'PB000022', 'PC000022', 'PS000003', '00930005', '网卡驱动异常，IP 设置冲突', 1, 'PR')
ON CONFLICT (sr_number, code) DO NOTHING;

COMMIT;
