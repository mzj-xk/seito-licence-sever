-- 表用途注释（给 psql / pgAdmin / Web「数据库」页看）
--
-- Prisma 不管理 COMMENT：schema.prisma 里的 /// 只用于生成 Prisma Client 的类型提示，
-- migrate dev 不会把它写进数据库，所以这里手写。改注释请新增迁移，不要修改本文件。

COMMENT ON TABLE "li_staff" IS '员工（现场支援工程师）';
COMMENT ON TABLE "li_staff_otp" IS '登录用一次性验证码（只存 sha256 哈希，不存明文）';
COMMENT ON TABLE "li_session" IS '登录会话（token、过期与撤销时间）';
COMMENT ON TABLE "li_chain" IS '连锁线（旧版 li_client.chain_code / li_client_chain）';
COMMENT ON TABLE "li_client" IS '客户 / 服务主体（旧版 li_client.type = Office）';
COMMENT ON TABLE "li_shop" IS '门店（旧版 li_client.type = Shop，office_code 指回服务主体）';
COMMENT ON TABLE "li_equipment_type" IS '设备分类（轻触电脑 / 厅面印机 / 厨房印机）';
COMMENT ON TABLE "li_device" IS '客户登记设备（吸收旧版 li_client_hardware + li_item 的最小版）';
COMMENT ON TABLE "li_job" IS '工单（现场支援 / 远程支援的派工单）';
COMMENT ON TABLE "li_model" IS '硬件型号（旧版 li_model 的精简版）';
COMMENT ON TABLE "li_part" IS '零件主档';
COMMENT ON TABLE "li_part_model" IS '零件 ↔ 型号合用关系（吸收旧版 li_part_item）';
COMMENT ON TABLE "li_sync_op" IS '离线同步幂等记录（同 opId 返回首次结果）';
