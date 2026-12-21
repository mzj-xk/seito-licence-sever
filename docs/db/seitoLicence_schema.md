# seitoLicence 数据库结构（只读参考）

> 由本地副本 `seito_licence_legacy` 自动生成，结构来自 RDS `seitoLicence` 的 `pg_dump --schema-only`。
> 仅作阅读参考：**不要**把它当作 Prisma 迁移源，旧表任何字段都不允许修改。
> 本地副本只有结构、没有数据，行数显示为「未知」属正常。
>
> 阅读方式：
> - `## 表名` 下面是 Prisma 风格的模型；模型名是自动 PascalCase，真实表名看 `@@map`
> - 外键单独列在模型下方（Prisma relation 需要命名，自动生成容易误导）
> - `Unsupported(...)` 表示 Prisma 不原生支持的类型（如 `interval`），以 PostgreSQL 类型为准
> - 重新生成：`node scripts/generate-legacy-schema-md.mjs`
> 生成时间：2026-12-21T02:56:42.544Z

## 总览

| 项 | 数量 |
| --- | --- |
| 表 | 276 |
| 视图 | 30 |
| 序列 | 116 |

## 表目录

### li_* 业务表（201）

- [li_accessories_stock](#li_accessories_stock)
- [li_accessory_stock_in](#li_accessory_stock_in)
- [li_accessory_stock_in_item](#li_accessory_stock_in_item)
- [li_brand](#li_brand)
- [li_broadband_company](#li_broadband_company)
- [li_bussiness_partner](#li_bussiness_partner)
- [li_bussiness_type](#li_bussiness_type)
- [li_client](#li_client)
- [li_client_accessories](#li_client_accessories)
- [li_client_auto_email](#li_client_auto_email)
- [li_client_auto_email_log](#li_client_auto_email_log)
- [li_client_auto_report](#li_client_auto_report)
- [li_client_chain](#li_client_chain)
- [li_client_contact](#li_client_contact)
- [li_client_dn](#li_client_dn)
- [li_client_dn_item](#li_client_dn_item)
- [li_client_dn_ms_item](#li_client_dn_ms_item)
- [li_client_file](#li_client_file)
- [li_client_hardware](#li_client_hardware)
- [li_client_hw_warranty_hist](#li_client_hw_warranty_hist)
- [li_client_ms_dn_item](#li_client_ms_dn_item)
- [li_client_octopus_device](#li_client_octopus_device)
- [li_client_octopus_dialup_statu](#li_client_octopus_dialup_statu)
- [li_client_octopus_err](#li_client_octopus_err)
- [li_client_octopus_log](#li_client_octopus_log)
- [li_client_octopus_version](#li_client_octopus_version)
- [li_client_register](#li_client_register)
- [li_client_register_hardware](#li_client_register_hardware)
- [li_client_register_loan](#li_client_register_loan)
- [li_client_register_loan_type](#li_client_register_loan_type)
- [li_client_register_log](#li_client_register_log)
- [li_client_remote_ip](#li_client_remote_ip)
- [li_client_sms](#li_client_sms)
- [li_client_software](#li_client_software)
- [li_client_stock_transfer](#li_client_stock_transfer)
- [li_client_stock_transfer_item](#li_client_stock_transfer_item)
- [li_client_stop_service_hist](#li_client_stop_service_hist)
- [li_client_sw_warranty_hist](#li_client_sw_warranty_hist)
- [li_client_warranty_history](#li_client_warranty_history)
- [li_client_warranty_hour](#li_client_warranty_hour)
- [li_client_warranty_hour_hist](#li_client_warranty_hour_hist)
- [li_client_web_login](#li_client_web_login)
- [li_client_web_oper_log](#li_client_web_oper_log)
- [li_equipment_transfer](#li_equipment_transfer)
- [li_equipment_transfer_item](#li_equipment_transfer_item)
- [li_equipment_type](#li_equipment_type)
- [li_equipment_type_item](#li_equipment_type_item)
- [li_generate_number](#li_generate_number)
- [li_grace_period](#li_grace_period)
- [li_hasp_key](#li_hasp_key)
- [li_holiday](#li_holiday)
- [li_in_house_quotation_item](#li_in_house_quotation_item)
- [li_in_house_record](#li_in_house_record)
- [li_in_house_record_action](#li_in_house_record_action)
- [li_in_house_record_file](#li_in_house_record_file)
- [li_in_house_record_in_out](#li_in_house_record_in_out)
- [li_in_house_record_lock](#li_in_house_record_lock)
- [li_in_house_status_history](#li_in_house_status_history)
- [li_in_house_wait_part](#li_in_house_wait_part)
- [li_inhouse_quot_status](#li_inhouse_quot_status)
- [li_inhouse_repair_status](#li_inhouse_repair_status)
- [li_inhouse_status](#li_inhouse_status)
- [li_io_import](#li_io_import)
- [li_item](#li_item)
- [li_item_other_serial](#li_item_other_serial)
- [li_item_rfid_tag](#li_item_rfid_tag)
- [li_item_source](#li_item_source)
- [li_item_source_item](#li_item_source_item)
- [li_item_status_history](#li_item_status_history)
- [li_job_list](#li_job_list)
- [li_job_list_attachment](#li_job_list_attachment)
- [li_job_order](#li_job_order)
- [li_job_order_file](#li_job_order_file)
- [li_job_order_item](#li_job_order_item)
- [li_lang_text](#li_lang_text)
- [li_location](#li_location)
- [li_ma_quotation](#li_ma_quotation)
- [li_ma_quotation_contact](#li_ma_quotation_contact)
- [li_ma_quotation_discount](#li_ma_quotation_discount)
- [li_ma_quotation_file](#li_ma_quotation_file)
- [li_ma_quotation_group](#li_ma_quotation_group)
- [li_ma_quotation_item](#li_ma_quotation_item)
- [li_ma_quotation_open_item](#li_ma_quotation_open_item)
- [li_ma_quotation_payment](#li_ma_quotation_payment)
- [li_ma_quotation_seito_contact](#li_ma_quotation_seito_contact)
- [li_manual_io](#li_manual_io)
- [li_model](#li_model)
- [li_model_file](#li_model_file)
- [li_model_ma](#li_model_ma)
- [li_onloan_transfer](#li_onloan_transfer)
- [li_onloan_transfer_item](#li_onloan_transfer_item)
- [li_part](#li_part)
- [li_part_bill_status](#li_part_bill_status)
- [li_part_item](#li_part_item)
- [li_part_serviceman](#li_part_serviceman)
- [li_part_stock_in](#li_part_stock_in)
- [li_part_stock_in_assign_ih](#li_part_stock_in_assign_ih)
- [li_part_stock_in_item](#li_part_stock_in_item)
- [li_part_stock_out](#li_part_stock_out)
- [li_part_stock_out_item](#li_part_stock_out_item)
- [li_part_writeoff](#li_part_writeoff)
- [li_part_writeoff_item](#li_part_writeoff_item)
- [li_position](#li_position)
- [li_potential_client](#li_potential_client)
- [li_potential_client_contact](#li_potential_client_contact)
- [li_potential_client_file](#li_potential_client_file)
- [li_potential_client_history](#li_potential_client_history)
- [li_problem_cause](#li_problem_cause)
- [li_problem_group](#li_problem_group)
- [li_problem_group_item](#li_problem_group_item)
- [li_problem_set](#li_problem_set)
- [li_problem_set_item](#li_problem_set_item)
- [li_project](#li_project)
- [li_project_contact](#li_project_contact)
- [li_project_job](#li_project_job)
- [li_project_job_client](#li_project_job_client)
- [li_project_job_client_job](#li_project_job_client_job)
- [li_project_job_type](#li_project_job_type)
- [li_project_outstanding](#li_project_outstanding)
- [li_project_outstanding_hist](#li_project_outstanding_hist)
- [li_project_schedule](#li_project_schedule)
- [li_project_standby](#li_project_standby)
- [li_project_task](#li_project_task)
- [li_project_task_hd](#li_project_task_hd)
- [li_project_task_old](#li_project_task_old)
- [li_project_task_task](#li_project_task_task)
- [li_project_type](#li_project_type)
- [li_quotation_group](#li_quotation_group)
- [li_quotation_group_item](#li_quotation_group_item)
- [li_quotation_selection_group](#li_quotation_selection_group)
- [li_reason](#li_reason)
- [li_remote_log](#li_remote_log)
- [li_remote_method](#li_remote_method)
- [li_repair_record](#li_repair_record)
- [li_repair_record_file](#li_repair_record_file)
- [li_repair_record_part](#li_repair_record_part)
- [li_repair_record_problem](#li_repair_record_problem)
- [li_report](#li_report)
- [li_rnd_job](#li_rnd_job)
- [li_rnd_job_file](#li_rnd_job_file)
- [li_rnd_job_module](#li_rnd_job_module)
- [li_rnd_job_version](#li_rnd_job_version)
- [li_rnd_job_work_staff](#li_rnd_job_work_staff)
- [li_sale_item](#li_sale_item)
- [li_sale_item_detail](#li_sale_item_detail)
- [li_sale_project](#li_sale_project)
- [li_sale_project_file](#li_sale_project_file)
- [li_sale_project_item](#li_sale_project_item)
- [li_sale_project_item_temp](#li_sale_project_item_temp)
- [li_sale_project_submit_log](#li_sale_project_submit_log)
- [li_sale_project_temp](#li_sale_project_temp)
- [li_sales_lead](#li_sales_lead)
- [li_sales_lead_contact](#li_sales_lead_contact)
- [li_sales_lead_file](#li_sales_lead_file)
- [li_sales_lead_history](#li_sales_lead_history)
- [li_sales_project_job](#li_sales_project_job)
- [li_sales_project_job_client](#li_sales_project_job_client)
- [li_sales_project_job_file](#li_sales_project_job_file)
- [li_sales_project_job_submit_log](#li_sales_project_job_submit_log)
- [li_sales_team](#li_sales_team)
- [li_sales_team_member](#li_sales_team_member)
- [li_scan_serial](#li_scan_serial)
- [li_seito_serial](#li_seito_serial)
- [li_serv_equip_model_bal_hist](#li_serv_equip_model_bal_hist)
- [li_service_equip_onloan](#li_service_equip_onloan)
- [li_service_record](#li_service_record)
- [li_service_record_attachment](#li_service_record_attachment)
- [li_service_record_inhouse_col](#li_service_record_inhouse_col)
- [li_service_record_inhouse_ret](#li_service_record_inhouse_ret)
- [li_service_record_onloan_lend](#li_service_record_onloan_lend)
- [li_service_record_onloan_ret](#li_service_record_onloan_ret)
- [li_service_record_part](#li_service_record_part)
- [li_service_record_problem](#li_service_record_problem)
- [li_service_record_se_part_col](#li_service_record_se_part_col)
- [li_service_record_se_part_use](#li_service_record_se_part_use)
- [li_service_record_serviceman](#li_service_record_serviceman)
- [li_serviceman_part_balance_hist](#li_serviceman_part_balance_hist)
- [li_sign_io](#li_sign_io)
- [li_sign_io_backup](#li_sign_io_backup)
- [li_sms_io](#li_sms_io)
- [li_sms_io_old](#li_sms_io_old)
- [li_staff_repair_equip_type](#li_staff_repair_equip_type)
- [li_stock_model_action](#li_stock_model_action)
- [li_stock_model_balance_hist](#li_stock_model_balance_hist)
- [li_stock_model_onloan_hist](#li_stock_model_onloan_hist)
- [li_stock_out](#li_stock_out)
- [li_stock_out_file](#li_stock_out_file)
- [li_stock_out_item](#li_stock_out_item)
- [li_stock_out_reserve](#li_stock_out_reserve)
- [li_stock_out_tradein](#li_stock_out_tradein)
- [li_stock_part_action](#li_stock_part_action)
- [li_stock_part_balance_hist](#li_stock_part_balance_hist)
- [li_stock_return](#li_stock_return)
- [li_stock_return_item](#li_stock_return_item)
- [li_supplier](#li_supplier)
- [li_supplier_dn](#li_supplier_dn)
- [li_supplier_dn_item](#li_supplier_dn_item)
- [li_system_position](#li_system_position)
- [li_writeoff](#li_writeoff)
- [li_writeoff_file](#li_writeoff_file)
- [li_writeoff_item](#li_writeoff_item)

### mn_* 人事/基础表（59）

- [mn_api_user](#mn_api_user)
- [mn_approval_staff](#mn_approval_staff)
- [mn_approval_type](#mn_approval_type)
- [mn_bus](#mn_bus)
- [mn_bus_route](#mn_bus_route)
- [mn_bus_section_fare](#mn_bus_section_fare)
- [mn_business_trip_record](#mn_business_trip_record)
- [mn_country](#mn_country)
- [mn_department](#mn_department)
- [mn_disciplined_record](#mn_disciplined_record)
- [mn_disciplined_record_detail](#mn_disciplined_record_detail)
- [mn_door](#mn_door)
- [mn_door_access](#mn_door_access)
- [mn_door_access_log](#mn_door_access_log)
- [mn_duty_record](#mn_duty_record)
- [mn_duty_record_detail](#mn_duty_record_detail)
- [mn_duty_request](#mn_duty_request)
- [mn_file2](#mn_file2)
- [mn_incentive_adjustment](#mn_incentive_adjustment)
- [mn_leave_bal_hist](#mn_leave_bal_hist)
- [mn_leave_record](#mn_leave_record)
- [mn_leave_record_detail](#mn_leave_record_detail)
- [mn_leave_record_type](#mn_leave_record_type)
- [mn_light_rail_fare](#mn_light_rail_fare)
- [mn_light_rail_station](#mn_light_rail_station)
- [mn_locale](#mn_locale)
- [mn_mtr_fare](#mn_mtr_fare)
- [mn_mtr_line](#mn_mtr_line)
- [mn_mtr_line_station](#mn_mtr_line_station)
- [mn_mtr_station](#mn_mtr_station)
- [mn_notice](#mn_notice)
- [mn_notice_log](#mn_notice_log)
- [mn_notice_mail](#mn_notice_mail)
- [mn_office_calendar_log](#mn_office_calendar_log)
- [mn_outdoor_record](#mn_outdoor_record)
- [mn_outlet](#mn_outlet)
- [mn_outlet_grp_det](#mn_outlet_grp_det)
- [mn_outlet_hd](#mn_outlet_hd)
- [mn_position](#mn_position)
- [mn_promote](#mn_promote)
- [mn_region](#mn_region)
- [mn_report](#mn_report)
- [mn_right_grp_det](#mn_right_grp_det)
- [mn_right_grp_hd](#mn_right_grp_hd)
- [mn_s_rights](#mn_s_rights)
- [mn_shift_record](#mn_shift_record)
- [mn_staff](#mn_staff)
- [mn_staff_config](#mn_staff_config)
- [mn_staff_file](#mn_staff_file)
- [mn_staff_fiscal_leave](#mn_staff_fiscal_leave)
- [mn_staff_free](#mn_staff_free)
- [mn_staff_free_log](#mn_staff_free_log)
- [mn_staff_title_hist](#mn_staff_title_hist)
- [mn_system_config](#mn_system_config)
- [mn_team](#mn_team)
- [mn_travelling](#mn_travelling)
- [mn_travelling_detail](#mn_travelling_detail)
- [mn_working_hour](#mn_working_hour)
- [mn_zimbra_calendar_log](#mn_zimbra_calendar_log)

### 其他表（16）

- [chain](#chain)
- [cso](#cso)
- [edit_log](#edit_log)
- [edit_rnd_d](#edit_rnd_d)
- [edit_rnd_s](#edit_rnd_s)
- [hasp_list](#hasp_list)
- [hasp_list_sz](#hasp_list_sz)
- [module_setting](#module_setting)
- [oper_log](#oper_log)
- [prog_setting](#prog_setting)
- [resource_bundle](#resource_bundle)
- [stflaps_a1](#stflaps_a1)
- [stflaps_b1](#stflaps_b1)
- [temp1](#temp1)
- [temp_close](#temp_close)
- [tmp_incentive](#tmp_incentive)

## chain

> 行数未知 · 5 列 · 主键 `code`

```prisma
model Chain {
  code     String   @db.Char(8)     @id
  desc1    String?  @db.VarChar(30)
  desc2    String?  @db.VarChar(30)
  url      String?  @db.VarChar(60)
  color    String?  @db.Char(6)
  @@map("chain")
}
```

## cso

> 行数未知 · 14 列 · 无主键

```prisma
model Cso {
  client_code               String?   @db.Char(6)
  model_code                String?   @db.VarChar(16)
  version                   String?   @db.VarChar(20)
  qty                       Int?      @db.SmallInt
  licence_code              String?   @db.Char(7)
  max_user                  Int?      @db.SmallInt
  start_use_date            DateTime? @db.Date
  warranty_start_date       DateTime? @db.Date
  warranty_end_date         DateTime? @db.Date
  delivered_qty             Int?      @db.SmallInt
  extend_by_client_warranty Boolean?
  warranty_type             String?   @db.Char(2)
  maintenance_qty           Int?      @db.SmallInt
  add_code                  String?   @db.Char(8)
  @@map("cso")
}
```

## edit_log

> 行数未知 · 9 列 · 无主键

```prisma
model EditLog {
  module     String?   @db.Char(2)
  datetime   DateTime? @db.Timestamp(6)
  staff      String?   @db.Char(7)
  operation  String?   @db.Char(1)
  table_name String?   @db.VarChar(60)
  key_value  String?   @db.VarChar(60)
  field_name String?   @db.VarChar(30)
  old_value  String?   @db.VarChar(60)
  new_value  String?   @db.VarChar(60)
  @@map("edit_log")
}
```

## edit_rnd_d

> 行数未知 · 2 列 · 无主键

```prisma
model EditRndD {
  max       DateTime? @db.Timestamp(6)
  key_value String?   @db.VarChar(60)
  @@map("edit_rnd_d")
}
```

## edit_rnd_s

> 行数未知 · 3 列 · 无主键

```prisma
model EditRndS {
  datetime  DateTime? @db.Timestamp(6)
  key_value String?   @db.VarChar(60)
  staff     String?   @db.Char(null)
  @@map("edit_rnd_s")
}
```

## hasp_list

> 行数未知 · 9 列 · 主键 `hasp_id`

```prisma
model HaspList {
  hasp_id      String   @db.VarChar(10) @id
  format       Int?
  expiry_month Int?
  action       Int?
  unlimit      Int?
  shop_code    String?  @db.Char(6)
  module       Int?
  verion       Int?
  max_user     Int                      @default(dbgenerated("nextval('hasp_list_max_user_seq'::regclass)"))
  @@map("hasp_list")
}
```

## hasp_list_sz

> 行数未知 · 9 列 · 主键 `hasp_id`

```prisma
model HaspListSz {
  hasp_id      String   @db.VarChar(10) @id
  format       Int?
  expiry_month Int?
  action       Int?
  unlimit      Int?
  shop_code    String?  @db.Char(6)
  module       Int?
  verion       Int?
  max_user     Int                      @default(dbgenerated("nextval('hasp_list_sz_max_user_seq'::regclass)"))
  @@map("hasp_list_sz")
}
```

## li_accessories_stock

> 行数未知 · 3 列 · 主键 `item_type, model_code`

```prisma
model LiAccessoriesStock {
  item_type  String   @db.Char(2)
  model_code String   @db.VarChar(16)
  qty        Int?
  @@id([item_type, model_code])
  @@map("li_accessories_stock")
}
```

**外键**

- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_accessory_stock_in

> 行数未知 · 9 列 · 主键 `code`

```prisma
model LiAccessoryStockIn {
  code          String    @db.Char(8)      @id
  supplier_code String?   @db.VarChar(10)
  dn_num        String?   @db.VarChar(20)
  delivery_date DateTime? @db.Date
  file_name     String?   @db.Char(200)
  po_num        String?   @db.VarChar(20)
  reference_num String?   @db.VarChar(30)
  created_by    String?   @db.Char(7)
  created_on    DateTime? @db.Timestamp(6)
  @@map("li_accessory_stock_in")
}
```

**外键**

- `FOREIGN KEY (supplier_code) REFERENCES li_supplier(code)`

## li_accessory_stock_in_item

> 行数未知 · 6 列 · 主键 `accessory_stock_in_code, model_code, line`

```prisma
model LiAccessoryStockInItem {
  accessory_stock_in_code String    @db.Char(8)
  model_code              String    @db.VarChar(16)
  qty                     Int?
  warranty_expiry         DateTime? @db.Date
  serial_num              String?   @db.VarChar(100)
  line                    Int       @db.SmallInt
  @@id([accessory_stock_in_code, model_code, line])
  @@map("li_accessory_stock_in_item")
}
```

**外键**

- `FOREIGN KEY (accessory_stock_in_code) REFERENCES li_accessory_stock_in(code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_brand

> 行数未知 · 5 列 · 主键 `code`

```prisma
model LiBrand {
  code      String   @db.VarChar(10)  @id
  desc1     String?  @db.VarChar(200)
  desc2     String?  @db.VarChar(200)
  suppliers String?  @db.VarChar(200)
  remarks   String?
  @@map("li_brand")
}
```

## li_broadband_company

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiBroadbandCompany {
  code     String   @db.Char(3)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("li_broadband_company")
}
```

## li_bussiness_partner

> 行数未知 · 14 列 · 主键 `code`

```prisma
model LiBussinessPartner {
  code         String   @db.VarChar(10)  @id
  desc1        String?  @db.VarChar(200)
  desc2        String?  @db.VarChar(200)
  addr1        String?  @db.VarChar(60)
  addr2        String?  @db.VarChar(60)
  addr3        String?  @db.VarChar(60)
  tel          String?  @db.VarChar(50)
  fax          String?  @db.VarChar(50)
  contact1     String?  @db.VarChar(200)
  contact2     String?  @db.VarChar(200)
  contact1tel  String?  @db.VarChar(50)
  contact2tel  String?  @db.VarChar(50)
  remarks      String?
  country_code String?  @db.Char(3)
  @@map("li_bussiness_partner")
}
```

**外键**

- `FOREIGN KEY (country_code) REFERENCES mn_country(code)`

## li_bussiness_type

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiBussinessType {
  code     String   @db.Char(2)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("li_bussiness_type")
}
```

## li_client

> 行数未知 · 109 列 · 主键 `code`

```prisma
model LiClient {
  code                         String    @db.Char(6)      @id
  office_code                  String?   @db.Char(6)
  name1                        String?   @db.VarChar(200)
  name2                        String?   @db.VarChar(200)
  bill_name                    String?   @db.VarChar(200)
  tel                          String?   @db.VarChar(30)
  fax                          String?   @db.VarChar(20)
  email                        String?   @db.VarChar(60)
  type                         String?   @db.Char(1)
  status                       String?   @db.Char(1)
  br_code                      String?   @db.VarChar(30)
  br_expire_date               DateTime? @db.Date
  handled_by                   String?   @db.VarChar(200)
  start_use_date               DateTime? @db.Date
  closed_date                  DateTime? @db.Date
  system_used                  String?
  remarks                      String?
  address1                     String?   @db.VarChar(60)
  address2                     String?   @db.VarChar(60)
  address3                     String?   @db.VarChar(60)
  region                       String?   @db.Char(3)
  country                      String?   @db.Char(3)
  zip                          String?   @db.Char(10)
  warranty_num                 String?   @db.VarChar(50)
  old_warranty_end_date        DateTime? @db.Date
  warranty_start_date          DateTime? @db.Date
  warranty_end_date            DateTime? @db.Date
  warranty_terms               String?
  warranty_contract_hour       Float?
  warranty_hour_bal            Float?
  warranty_handled_by          String?   @db.VarChar(200)
  quotation_num                String?   @db.VarChar(50)
  invoice_num                  String?   @db.VarChar(50)
  salesman                     String?   @db.VarChar(200)
  project_num                  String?   @db.VarChar(20)
  projectman                   String?   @db.VarChar(200)
  install_date                 DateTime? @db.Date
  use_date                     DateTime? @db.Date
  hasp_type                    String?   @db.Char(5)
  hasp_code                    String?   @db.Char(10)
  software_remarks             String?
  deposit_receive_date         DateTime? @db.Date
  second_payment_receive_date  DateTime? @db.Date
  special_approved_by          String?   @db.Char(7)
  special_approved_on          DateTime? @db.Timestamp(6)
  normal_service_start         DateTime? @db.Time(6)
  normal_service_end           DateTime? @db.Time(6)
  holiday_service_start        DateTime? @db.Time(6)
  holiday_service_end          DateTime? @db.Time(6)
  warranty_type                String?   @db.Char(2)
  payment_terms                String?   @db.Char(1)
  credit_limit                 Float?
  bussiness_type               String?   @db.Char(2)
  delivery_cod                 Boolean?
  receipt_num_deposit          String?   @db.VarChar(20)
  receipt_num_2nd_payment      String?   @db.VarChar(20)
  allow_add_hardware_serial    Boolean                    @default(true)
  project_remark               String?
  last_warranty_type           String?   @db.Char(2)
  warranty_grace_period_code   String    @db.Char(1)      @default(dbgenerated("'A'::bpchar"))
  job_count_service            Boolean?                   @default(false)
  on_site_job_count_bal        Int?                       @default(0)
  remote_job_count_bal         Int?                       @default(0)
  on_site_job_count            Int?                       @default(0)
  remote_job_count             Int?                       @default(0)
  web_login_alias              String?   @db.VarChar(20)  @unique
  web_report_period            String?   @db.Char(1)
  warranty_remark              String?
  credit_day                   Int?      @db.SmallInt
  credit_remark                String?
  broadband_company            String?   @db.Char(3)
  broadband_expiry             DateTime? @db.Date
  remote_method1               String?   @db.Char(3)
  remote_method1_port          Int?
  remote_method2               String?   @db.Char(3)
  remote_method2_port          Int?
  fix_ip                       Boolean?
  remote_contact               String?   @db.VarChar(100)
  remote_remark                String?
  mtr_station_1                Int?      @db.SmallInt
  mtr_station_2                Int?      @db.SmallInt
  light_rail_station           Int?      @db.SmallInt
  stop_service                 Boolean?                   @default(false)
  delivery_cod_date            DateTime? @db.Date
  project_type                 String?   @db.VarChar(10)
  bussiness_partner_code       String?   @db.VarChar(6)
  damage_rank                  Float?
  sms_alias                    String?   @db.VarChar(20)
  check_octopus                Boolean?                   @default(false)
  bill_location                String?   @db.Char(2)
  hasp_expiry_date             DateTime? @db.Date
  hasp_auto_update             Boolean?                   @default(false)
  licence_code                 String?   @db.Char(7)
  monitor_passkey              String?   @db.VarChar(50)
  allow_register               Boolean?                   @default(false)
  allow_connect                Boolean?                   @default(false)
  contact_date                 DateTime? @db.Date
  stop_service_remark          String?                    @default(dbgenerated("''::text"))
  ma_name                      String?   @db.VarChar(200)
  hasp_count_as_five           Boolean?                   @default(false)
  warranty_invoice_no          String?   @db.VarChar(50)
  chain_code                   String?   @db.VarChar(50)
  expected_close_date          DateTime? @db.Date
  license_limit                Int?      @db.SmallInt     @default(0)
  loan_license_default_periods Int?      @db.SmallInt     @default(0)
  kwxyz_user                   Int?      @db.SmallInt     @default(1)
  grace_period                 Int?      @db.SmallInt
  force_subscription_check     Boolean?
  grace_period_per_call        Boolean?
  @@map("li_client")
}
```

**外键**

- `FOREIGN KEY (country) REFERENCES mn_country(code)`
- `FOREIGN KEY (hasp_type) REFERENCES li_hasp_key(hasp_type)`
- `FOREIGN KEY (office_code) REFERENCES li_client(code)`
- `FOREIGN KEY (region) REFERENCES mn_region(code)`

## li_client_accessories

> 行数未知 · 6 列 · 主键 `client_code, model_code, provided_by, stock_out_type`

```prisma
model LiClientAccessories {
  client_code    String   @db.Char(6)
  model_code     String   @db.VarChar(16)
  qty            Int?
  delivered_qty  Int?
  provided_by    String   @db.Char(2)
  stock_out_type String   @db.Char(2)     @default(dbgenerated("'SA'::bpchar"))
  @@id([client_code, model_code, provided_by, stock_out_type])
  @@map("li_client_accessories")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_client_auto_email

> 行数未知 · 2 列 · 主键 `client_code, email`

```prisma
model LiClientAutoEmail {
  client_code String   @db.Char(6)
  email       String   @db.VarChar(60)
  @@id([client_code, email])
  @@map("li_client_auto_email")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`

## li_client_auto_email_log

> 行数未知 · 11 列 · 主键 `code`

```prisma
model LiClientAutoEmailLog {
  code                 String    @db.Char(8)      @id
  email_datetime       DateTime? @db.Timestamp(6)
  client_code          String?   @db.Char(6)
  to_address           String?
  subject              String?
  content              String?
  from_address         String?
  attachment           String?
  email_success        Boolean?
  email_log            String?
  last_update_datetime DateTime? @db.Timestamp(6)
  @@map("li_client_auto_email_log")
}
```

## li_client_auto_report

> 行数未知 · 6 列 · 主键 `client_code, report_id, type`

```prisma
model LiClientAutoReport {
  client_code  String   @db.Char(6)
  report_id    String   @db.Char(5)
  type         String   @db.Char(2)
  day_of_month Int?     @db.SmallInt
  lang_type    String?  @db.VarChar(20)
  file_type    String?  @db.VarChar(20)
  @@id([client_code, report_id, type])
  @@map("li_client_auto_report")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`

## li_client_chain

> 行数未知 · 4 列 · 主键 `client_code, code`

```prisma
model LiClientChain {
  client_code String   @db.Char(6)
  code        String   @db.Char(8)
  desc1       String?  @db.VarChar(200)
  desc2       String?  @db.VarChar(200)
  @@id([client_code, code])
  @@map("li_client_chain")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`

## li_client_contact

> 行数未知 · 8 列 · 主键 `client_code, sequence`

```prisma
model LiClientContact {
  client_code String   @db.Char(6)
  sequence    Int      @db.SmallInt
  name        String   @db.VarChar(60)
  tel         String?  @db.VarChar(20)
  fax         String?  @db.VarChar(20)
  mobile      String?  @db.VarChar(20)
  email       String?  @db.VarChar(60)
  position    String?  @db.VarChar(200)
  @@id([client_code, sequence])
  @@map("li_client_contact")
}
```

## li_client_dn

> 行数未知 · 32 列 · 主键 `dn_code`

```prisma
model LiClientDn {
  dn_code                String    @db.Char(8)      @id
  create_date            DateTime? @db.Timestamp(6)
  client_code            String?   @db.Char(6)
  bill_name              String?   @db.VarChar(250)
  addr1                  String?   @db.VarChar(60)
  addr2                  String?   @db.VarChar(60)
  addr3                  String?   @db.VarChar(60)
  fax                    String?   @db.VarChar(20)
  tel                    String?   @db.VarChar(30)
  attention              String?   @db.VarChar(255)
  terms                  String?   @db.VarChar(255)
  due_date               DateTime? @db.Date
  reference              String?   @db.VarChar(30)
  representative         String?   @db.VarChar(100)
  delivered_comfirm_by   String?   @db.Char(7)
  delivered_comfirm_date DateTime? @db.Timestamp(6)
  printed_by             String?   @db.Char(7)
  printed_on             DateTime? @db.Timestamp(6)
  last_reprinted_by      String?   @db.Char(7)
  last_reprinted_on      DateTime? @db.Timestamp(6)
  last_modified_by       String?   @db.Char(7)
  last_modified_on       DateTime? @db.Timestamp(6)
  reprint_count          Int?
  remarks                String?
  use_date               DateTime? @db.Date
  print_tradein          Boolean?                   @default(false)
  created_by             String?   @db.Char(7)
  delivery_by            String?   @db.Char(7)
  client_dn_type         String    @db.Char(2)      @default(dbgenerated("'SA'::bpchar"))
  chop_confirmed_by      String?   @db.Char(7)
  chop_confirmed_date    DateTime? @db.Timestamp(6)
  multi_shop             Boolean?                   @default(false)
  @@map("li_client_dn")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (delivered_comfirm_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (last_modified_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (last_reprinted_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (printed_by) REFERENCES mn_staff(code)`

## li_client_dn_item

> 行数未知 · 12 列 · 主键 `dn_code, line`

```prisma
model LiClientDnItem {
  dn_code           String    @db.Char(8)
  line              Int
  model_code        String?   @db.VarChar(16)
  serial_num        String?   @db.VarChar(200)
  qty               Int?
  remarks           String?
  provided_by       String?   @db.Char(2)
  item_key_code     String?   @db.Char(8)
  version           String?   @db.VarChar(20)
  licence_code      String?   @db.VarChar(7)
  add_date          DateTime? @db.Date
  software_add_code String?   @db.Char(8)
  @@id([dn_code, line])
  @@map("li_client_dn_item")
}
```

**外键**

- `FOREIGN KEY (dn_code) REFERENCES li_client_dn(dn_code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_client_dn_ms_item

> 行数未知 · 10 列 · 主键 `dn_code, line`

```prisma
model LiClientDnMsItem {
  dn_code           String   @db.Char(8)
  line              Int
  shop_code         String?  @db.Char(6)
  model_code        String?  @db.VarChar(16)
  qty               Int?
  remarks           String?
  provided_by       String?  @db.Char(2)
  version           String?  @db.VarChar(20)
  licence_code      String?  @db.Char(7)
  software_add_code String?  @db.Char(8)
  @@id([dn_code, line])
  @@map("li_client_dn_ms_item")
}
```

**外键**

- `FOREIGN KEY (dn_code) REFERENCES li_client_dn(dn_code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`
- `FOREIGN KEY (shop_code) REFERENCES li_client(code)`

## li_client_file

> 行数未知 · 8 列 · 主键 `client_code, file_index`

```prisma
model LiClientFile {
  client_code      String    @db.Char(6)
  file_index       Int       @db.SmallInt
  file_desc        String?   @db.VarChar(200)
  file_date        DateTime? @db.Timestamp(6)
  file_by          String?   @db.Char(7)
  file_level_group String?   @db.Char(1)
  file_level       Int?      @db.SmallInt
  file_name        String?   @db.VarChar(200)
  @@id([client_code, file_index])
  @@map("li_client_file")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (file_by) REFERENCES mn_staff(code)`

## li_client_hardware

> 行数未知 · 19 列 · 主键 `client_code, item_key_code`

```prisma
model LiClientHardware {
  client_code               String    @db.Char(6)
  item_key_code             String    @db.Char(8)
  delivery_date             DateTime? @db.Date
  start_use_date            DateTime? @db.Date
  location                  String?   @db.VarChar(8)
  quotation                 String?   @db.VarChar(20)
  dn_num                    String?   @db.VarChar(20)
  warranty_start            DateTime? @db.Date
  warranty_end              DateTime? @db.Date
  warranty_type             String?   @db.Char(2)
  provided_by               String?   @db.Char(2)
  remark                    String?
  extend_by_client_warranty Boolean?                   @default(false)
  verify                    Boolean?
  location_additional       String?   @db.VarChar(100)
  quotation_item_code       String?   @db.VarChar(8)
  current_warranty_start    DateTime? @db.Date
  current_warranty_end      DateTime? @db.Date
  current_warranty_type     String?   @db.Char(2)      @default(dbgenerated("'NO'::bpchar"))
  @@id([client_code, item_key_code])
  @@map("li_client_hardware")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (item_key_code) REFERENCES li_item(key_code)`

## li_client_hw_warranty_hist

> 行数未知 · 11 列 · 主键 `code`

```prisma
model LiClientHwWarrantyHist {
  code           String    @db.Char(8)      @id
  client_code    String?   @db.Char(6)
  item_key_code  String?   @db.Char(8)
  created_by     String?   @db.Char(7)
  created_on     DateTime? @db.Timestamp(6)
  warranty_start DateTime? @db.Date
  warranty_end   DateTime? @db.Date
  warranty_type  String?   @db.Char(2)
  remark         String?
  modified_by    String?   @db.Char(7)
  modified_on    DateTime? @db.Timestamp(6)
  @@map("li_client_hw_warranty_hist")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (item_key_code) REFERENCES li_item(key_code)`

## li_client_ms_dn_item

> 行数未知 · 11 列 · 主键 `dn_code, line`

```prisma
model LiClientMsDnItem {
  dn_code           String   @db.Char(8)
  line              Int
  shop_code         String?  @db.Char(6)
  model_code        String?  @db.VarChar(16)
  qty               Int?
  remarks           String?
  provided_by       String?  @db.Char(2)
  item_key_code     String?  @db.Char(8)
  version           String?  @db.VarChar(20)
  licence_code      String?  @db.Char(7)
  software_add_code String?  @db.Char(8)
  @@id([dn_code, line])
  @@map("li_client_ms_dn_item")
}
```

**外键**

- `FOREIGN KEY (dn_code) REFERENCES li_client_dn(dn_code)`
- `FOREIGN KEY (item_key_code) REFERENCES li_item(key_code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`
- `FOREIGN KEY (shop_code) REFERENCES li_client(code)`

## li_client_octopus_device

> 行数未知 · 9 列 · 主键 `device_id`

```prisma
model LiClientOctopusDevice {
  device_id             String    @db.VarChar(10)  @id
  client_code           String?   @db.Char(6)
  outlet                String?   @db.VarChar(5)
  station               String?   @db.VarChar(3)
  firmware_version      String?   @db.VarChar(20)
  full_blist_version    String?   @db.VarChar(20)
  interim_blist_version String?   @db.VarChar(20)
  status                String?   @db.Char(1)
  update_datetime       DateTime? @db.Timestamp(6)
  @@map("li_client_octopus_device")
}
```

## li_client_octopus_dialup_statu

> 行数未知 · 15 列 · 主键 `code`

```prisma
model LiClientOctopusDialupStatu {
  code                    String    @db.Char(8)      @id
  client_code             String?   @db.Char(6)
  datetime                DateTime? @db.Timestamp(6)
  aborted_by_user         Boolean?
  dialup_success          Boolean?
  dialup_count            Int?      @db.SmallInt
  upload_success          Boolean?
  upload_dir_file_count   Int?      @db.SmallInt
  ftp_upload_count        Int?      @db.SmallInt
  download_success        Boolean?
  ftp_download_count      Int?      @db.SmallInt
  download_dir_file_count Int?      @db.SmallInt
  setting                 String?
  log                     String?
  upload_datetime         DateTime? @db.Timestamp(6)
  @@map("li_client_octopus_dialup_statu")
}
```

## li_client_octopus_err

> 行数未知 · 10 列 · 主键 `code`

```prisma
model LiClientOctopusErr {
  code         String    @db.Char(8)      @id
  client_code  String?   @db.Char(6)
  datetime     DateTime? @db.Timestamp(6)
  device_id    String?   @db.VarChar(10)
  outlet       String?   @db.VarChar(5)
  station      String?   @db.VarChar(3)
  type         String?   @db.Char(4)
  db_value     String?   @db.VarChar(20)
  upload_value String?   @db.VarChar(20)
  remark       String?
  @@map("li_client_octopus_err")
}
```

## li_client_octopus_log

> 行数未知 · 16 列 · 主键 `code`

```prisma
model LiClientOctopusLog {
  code                  String    @db.Char(8)      @id
  client_code           String?   @db.Char(6)
  datetime              DateTime? @db.Timestamp(6)
  device_id             String?   @db.VarChar(10)
  outlet                String?   @db.VarChar(5)
  station               String?   @db.VarChar(3)
  file_name             String?   @db.VarChar(30)
  file_size             BigInt?
  file_datetime         DateTime? @db.Timestamp(6)
  upload_success        Boolean?
  upload_datetime       DateTime? @db.Timestamp(6)
  file_not_found        Boolean?
  firmware_version      String?   @db.VarChar(20)
  full_blist_version    String?   @db.VarChar(20)
  interim_blist_version String?   @db.VarChar(20)
  remark                String?
  @@map("li_client_octopus_log")
}
```

## li_client_octopus_version

> 行数未知 · 6 列 · 主键 `client_code, date`

```prisma
model LiClientOctopusVersion {
  client_code           String    @db.Char(6)
  date                  DateTime  @db.Date
  firmware_version      String?   @db.VarChar(20)
  full_blist_version    String?   @db.VarChar(20)
  interim_blist_version String?   @db.VarChar(20)
  upload_datetime       DateTime? @db.Timestamp(6)
  @@id([client_code, date])
  @@map("li_client_octopus_version")
}
```

## li_client_register

> 行数未知 · 9 列 · 主键 `client_code, license_id`

```prisma
model LiClientRegister {
  client_code             String    @db.Char(6)
  license_id              String    @db.VarChar(50)
  hardware_id             String?   @db.VarChar(20)
  created_datetime        DateTime? @db.Timestamp(6)
  last_modifited_datetime DateTime? @db.Timestamp(6)
  registered_datetime     DateTime? @db.Timestamp(6)
  license_content         String?
  allow_temp_license      Boolean?                   @default(false)
  suspend                 Boolean?                   @default(false)
  @@id([client_code, license_id])
  @@map("li_client_register")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`

## li_client_register_hardware

> 行数未知 · 2 列 · 主键 `hardware_id`

```prisma
model LiClientRegisterHardware {
  hardware_id String   @db.VarChar(20) @id
  suspend     Boolean?                 @default(false)
  @@map("li_client_register_hardware")
}
```

## li_client_register_loan

> 行数未知 · 11 列 · 主键 `license_id`

```prisma
model LiClientRegisterLoan {
  license_id              String    @db.VarChar(50)  @id
  client_code             String?   @db.Char(6)
  hardware_id             String?   @db.VarChar(20)
  created_datetime        DateTime? @db.Timestamp(6)
  last_modifited_datetime DateTime? @db.Timestamp(6)
  registered_datetime     DateTime? @db.Timestamp(6)
  license_content         String?
  allow_temp_license      Boolean?                   @default(false)
  suspend                 Boolean?                   @default(false)
  hardware_desc           String?   @db.VarChar(250)
  loan_type               String?   @db.Char(5)
  @@map("li_client_register_loan")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (loan_type) REFERENCES li_client_register_loan_type(code)`

## li_client_register_loan_type

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiClientRegisterLoanType {
  code           String   @db.Char(5)     @id
  type_desc      String?  @db.VarChar(50)
  offline_action Boolean?                 @default(false)
  @@map("li_client_register_loan_type")
}
```

## li_client_register_log

> 行数未知 · 8 列 · 无主键

```prisma
model LiClientRegisterLog {
  client_code      String?   @db.Char(6)
  license_id       String?   @db.VarChar(50)
  hardware_id      String?   @db.VarChar(20)
  created_datetime DateTime? @db.Timestamp(6)
  username         String?   @db.VarChar(250)
  action           String?   @db.Char(4)
  alert            Boolean?                   @default(false)
  extra_info       String?
  @@map("li_client_register_log")
}
```

## li_client_remote_ip

> 行数未知 · 7 列 · 主键 `client_code`

```prisma
model LiClientRemoteIp {
  client_code     String    @db.Char(6)      @id
  ip              String?   @db.VarChar(30)
  update_datetime DateTime? @db.Timestamp(6)
  remote_type     String?   @db.Char(1)
  cfg_name        String?   @db.VarChar(60)
  remark          String?
  cfg_file        Bytes?
  @@map("li_client_remote_ip")
}
```

## li_client_sms

> 行数未知 · 4 列 · 主键 `client_code, mobile`

```prisma
model LiClientSms {
  client_code String   @db.Char(6)
  mobile      String   @db.VarChar(20)
  name1       String?  @db.VarChar(60)
  name2       String?  @db.VarChar(60)
  @@id([client_code, mobile])
  @@map("li_client_sms")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`

## li_client_software

> 行数未知 · 18 列 · 主键 `client_code, model_code, version, licence_code, add_code`

```prisma
model LiClientSoftware {
  client_code               String    @db.Char(6)
  model_code                String    @db.VarChar(16)
  version                   String    @db.VarChar(20)
  qty                       Int?      @db.SmallInt
  licence_code              String    @db.Char(7)
  max_user                  Int?      @db.SmallInt
  start_use_date            DateTime? @db.Date
  warranty_start_date       DateTime? @db.Date
  warranty_end_date         DateTime? @db.Date
  delivered_qty             Int?      @db.SmallInt
  extend_by_client_warranty Boolean?                  @default(false)
  warranty_type             String?   @db.Char(2)     @default(dbgenerated("'LO'::bpchar"))
  maintenance_qty           Int?      @db.SmallInt
  add_code                  String    @db.Char(8)
  verify                    Boolean?
  remark                    String?
  end_use_date              DateTime? @db.Date
  grace_periods             Int?      @db.SmallInt    @default(0)
  @@id([client_code, model_code, version, licence_code, add_code])
  @@map("li_client_software")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_client_stock_transfer

> 行数未知 · 9 列 · 主键 `key_code`

```prisma
model LiClientStockTransfer {
  key_code         String    @db.Char(8)      @id
  from_client_code String?   @db.Char(6)
  to_client_code   String?   @db.Char(6)
  approved_by      String?   @db.Char(7)
  approved_on      DateTime? @db.Timestamp(6)
  remarks          String?
  transfer_type    String?   @db.Char(2)
  created_by       String?   @db.Char(7)
  created_on       DateTime? @db.Timestamp(6)
  @@map("li_client_stock_transfer")
}
```

**外键**

- `FOREIGN KEY (approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (from_client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (to_client_code) REFERENCES li_client(code)`

## li_client_stock_transfer_item

> 行数未知 · 3 列 · 主键 `key_code, item_key_code`

```prisma
model LiClientStockTransferItem {
  key_code      String   @db.Char(8)
  item_key_code String   @db.Char(8)
  equipment_num String?  @db.Char(6)
  @@id([key_code, item_key_code])
  @@map("li_client_stock_transfer_item")
}
```

**外键**

- `FOREIGN KEY (item_key_code) REFERENCES li_item(key_code)`

## li_client_stop_service_hist

> 行数未知 · 8 列 · 主键 `code`

```prisma
model LiClientStopServiceHist {
  code                      String    @db.Char(8)      @id
  client_code               String?   @db.Char(6)
  stop_service_start        DateTime? @db.Timestamp(6)
  stop_service_end          DateTime? @db.Timestamp(6)
  stop_service_start_by     String?   @db.Char(7)
  stop_service_end_by       String?   @db.Char(7)
  stop_service_start_remark String?
  stop_service_end_remark   String?
  @@map("li_client_stop_service_hist")
}
```

## li_client_sw_warranty_hist

> 行数未知 · 14 列 · 主键 `code`

```prisma
model LiClientSwWarrantyHist {
  code              String    @db.Char(8)      @id
  client_code       String?   @db.Char(6)
  model_code        String?   @db.VarChar(16)
  version           String?   @db.VarChar(20)
  licence_code      String?   @db.Char(7)
  created_by        String?   @db.Char(7)
  created_on        DateTime? @db.Timestamp(6)
  warranty_start    DateTime? @db.Date
  warranty_end      DateTime? @db.Date
  warranty_type     String?   @db.Char(2)
  remark            String?
  maintenance_qty   Int?      @db.SmallInt
  add_date          DateTime? @db.Date
  software_add_code String?   @db.Char(8)
  @@map("li_client_sw_warranty_hist")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_client_warranty_history

> 行数未知 · 20 列 · 主键 `code`

```prisma
model LiClientWarrantyHistory {
  code                       String    @db.Char(8)      @id
  client_code                String    @db.Char(6)
  warranty_start_date        DateTime? @db.Date
  warranty_end_date          DateTime? @db.Date
  warranty_type              String?   @db.Char(2)
  warranty_grace_period_code String    @db.Char(1)      @default(dbgenerated("'A'::bpchar"))
  job_count_service          Boolean?                   @default(false)
  normal_service_start       DateTime? @db.Time(6)
  normal_service_end         DateTime? @db.Time(6)
  holiday_service_start      DateTime? @db.Time(6)
  holiday_service_end        DateTime? @db.Time(6)
  warranty_num               String?   @db.VarChar(50)
  warranty_handled_by        String?   @db.VarChar(200)
  created_by                 String?   @db.Char(7)
  created_on                 DateTime? @db.Timestamp(6)
  modified_by                String?   @db.Char(7)
  modified_on                DateTime? @db.Timestamp(6)
  remark                     String?
  old_warranty_end_date      DateTime? @db.Date
  warranty_invoice_no        String?   @db.VarChar(50)
  @@map("li_client_warranty_history")
}
```

## li_client_warranty_hour

> 行数未知 · 8 列 · 主键 `code`

```prisma
model LiClientWarrantyHour {
  code        String    @db.Char(8)      @id
  client_code String?   @db.Char(6)
  invoice_num String?   @db.VarChar(20)
  add_hour    Int?
  created_by  String?   @db.Char(7)
  created_on  DateTime? @db.Timestamp(6)
  remarks     String?
  add_type    String?   @db.Char(2)      @default(dbgenerated("'HR'::bpchar"))
  @@map("li_client_warranty_hour")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`

## li_client_warranty_hour_hist

> 行数未知 · 11 列 · 主键 `code`

```prisma
model LiClientWarrantyHourHist {
  code             String    @db.Char(8)      @id
  client_code      String?   @db.Char(7)
  invoice_num      String?   @db.VarChar(20)
  table_name       String?   @db.VarChar(50)
  table_key        String?   @db.VarChar(20)
  created_by       String?   @db.Char(7)
  created_on       DateTime? @db.Timestamp(6)
  previous_balance Int?
  add_hour         Int?
  balance          Int?
  history_type     String?   @db.Char(2)      @default(dbgenerated("'HR'::bpchar"))
  @@map("li_client_warranty_hour_hist")
}
```

## li_client_web_login

> 行数未知 · 10 列 · 主键 `client_code, username`

```prisma
model LiClientWebLogin {
  client_code           String   @db.Char(6)
  username              String   @db.VarChar(20)
  password              String?
  name1                 String?  @db.VarChar(60)
  name2                 String?  @db.VarChar(60)
  email                 String?  @db.VarChar(60)
  depart                String?  @db.VarChar(200)
  position              String?  @db.VarChar(200)
  status                String?  @db.Char(1)
  force_change_password Boolean?
  @@id([client_code, username])
  @@map("li_client_web_login")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`

## li_client_web_oper_log

> 行数未知 · 6 列 · 无主键

```prisma
model LiClientWebOperLog {
  datetime    DateTime? @db.Timestamp(6)
  client_code String?   @db.Char(6)
  username    String?   @db.VarChar(20)
  log_type    String?   @db.Char(2)
  remark1     String?   @db.VarChar(100)
  remark2     String?
  @@map("li_client_web_oper_log")
}
```

## li_equipment_transfer

> 行数未知 · 7 列 · 主键 `equipment_transfer_code`

```prisma
model LiEquipmentTransfer {
  equipment_transfer_code String    @db.Char(8)      @id
  client_code             String?   @db.Char(6)
  created_by              String?   @db.Char(7)
  created_on              DateTime? @db.Timestamp(6)
  approved_by             String?   @db.Char(7)
  approved_on             DateTime? @db.Timestamp(6)
  remarks                 String?
  @@map("li_equipment_transfer")
}
```

**外键**

- `FOREIGN KEY (approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`

## li_equipment_transfer_item

> 行数未知 · 6 列 · 主键 `equipment_transfer_code, item_key_code`

```prisma
model LiEquipmentTransferItem {
  equipment_transfer_code String    @db.Char(8)
  item_key_code           String    @db.Char(8)
  warranty_start_date     DateTime? @db.Date
  warranty_end_date       DateTime? @db.Date
  warranty_type           String?   @db.Char(2)
  equipment_num           String?   @db.Char(6)
  @@id([equipment_transfer_code, item_key_code])
  @@map("li_equipment_transfer_item")
}
```

## li_equipment_type

> 行数未知 · 7 列 · 主键 `code`

```prisma
model LiEquipmentType {
  code                  String   @db.VarChar(16)  @id
  type                  String?  @db.Char(2)
  desc1                 String?  @db.VarChar(200)
  desc2                 String?  @db.VarChar(200)
  remarks               String?
  initial_char          String?  @db.Char(1)
  loan_license_avaiable Boolean?
  @@map("li_equipment_type")
}
```

## li_equipment_type_item

> 行数未知 · 2 列 · 主键 `equipment_type_code, problem_group_code`

```prisma
model LiEquipmentTypeItem {
  equipment_type_code String   @db.VarChar(16)
  problem_group_code  String   @db.Char(8)
  @@id([equipment_type_code, problem_group_code])
  @@map("li_equipment_type_item")
}
```

**外键**

- `FOREIGN KEY (equipment_type_code) REFERENCES li_equipment_type(code)`
- `FOREIGN KEY (problem_group_code) REFERENCES li_problem_group(code)`

## li_generate_number

> 行数未知 · 7 列 · 主键 `generate_number, generate_type`

```prisma
model LiGenerateNumber {
  generate_number  String    @db.VarChar(20)
  generate_type    String    @db.Char(3)
  client_code      String?   @db.Char(6)
  created_by       String?   @db.Char(7)
  created_datetime DateTime? @db.Timestamp(6)
  remark           String?
  mark_void        Boolean?                   @default(false)
  @@id([generate_number, generate_type])
  @@map("li_generate_number")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`

## li_grace_period

> 行数未知 · 4 列 · 主键 `code`

```prisma
model LiGracePeriod {
  code      String   @db.Char(1)      @id
  desc1     String   @db.VarChar(200) @unique
  desc2     String   @db.VarChar(200) @unique
  grace_day Int?
  @@map("li_grace_period")
}
```

## li_hasp_key

> 行数未知 · 5 列 · 主键 `hasp_type`

```prisma
model LiHaspKey {
  hasp_type String   @db.Char(5)      @id
  desc1     String?  @db.VarChar(200)
  password  String?
  sequence  Int?     @db.SmallInt
  key       Int?     @db.SmallInt
  @@map("li_hasp_key")
}
```

## li_holiday

> 行数未知 · 6 列 · 主键 `holiday`

```prisma
model LiHoliday {
  holiday   DateTime @db.Date        @id
  desc1     String?  @db.VarChar(30)
  desc2     String?  @db.VarChar(30)
  keymap    String?  @db.Char(8)
  bill_disc Int?     @db.SmallInt
  general   String?  @db.Char(2)
  @@map("li_holiday")
}
```

## li_in_house_quotation_item

> 行数未知 · 6 列 · 主键 `code`

```prisma
model LiInHouseQuotationItem {
  code                 String   @db.Char(8)     @id
  in_house_record_code String?  @db.Char(7)
  type                 String?  @db.Char(1)
  hardware_code        String?  @db.VarChar(16)
  qty                  Int?
  remarks              String?
  @@map("li_in_house_quotation_item")
}
```

## li_in_house_record

> 行数未知 · 65 列 · 主键 `code`

```prisma
model LiInHouseRecord {
  code                        String    @db.Char(7)      @id
  status                      String?   @db.Char(2)
  client_code                 String?   @db.Char(6)
  model_code                  String?   @db.VarChar(16)
  serial_num                  String?   @db.VarChar(100)
  supplier_warranty           Boolean?
  repair_start_date           DateTime? @db.Date
  repair_finish_date          DateTime? @db.Date
  collect_sr_number           String?   @db.Char(8)
  return_sr_number            String?   @db.Char(8)
  remarks                     String?
  part_code                   String?   @db.VarChar(16)
  in_charge                   String?   @db.Char(7)
  need_warranty_approval      Boolean                    @default(false)
  seito_warranty_type         String?   @db.Char(2)
  repair_status               String?   @db.Char(2)
  quotation_status            String?   @db.Char(2)
  new_model_code              String?   @db.VarChar(16)
  new_serial_num              String?   @db.VarChar(100)
  item_type                   String?   @db.Char(2)
  created_by                  String?   @db.Char(7)
  created_on                  DateTime? @db.Timestamp(6)
  last_status                 String?   @db.Char(2)
  equipment_pick_by           String?   @db.Char(7)
  equipment_pick_datetime     DateTime? @db.Timestamp(6)
  new_equipment_num           String?   @db.Char(6)
  replacement_quotation       Boolean?
  quotation_num               String?   @db.VarChar(30)
  return_damage_unit          Boolean?
  dn_num                      String?   @db.VarChar(30)
  last_roll_back              Boolean?
  delivery_handover_by        String?   @db.Char(7)
  delivery_handover_datetime  DateTime? @db.Timestamp(6)
  repairing_quotation         Boolean?
  item_status                 String?   @db.Char(2)
  swap_equipment_num          String?   @db.Char(6)
  item_key_code               String?   @db.Char(8)
  new_item_key_code           String?   @db.Char(8)
  quotation_request_by        String?   @db.Char(7)
  service_record_inhouse_code String?   @db.Char(8)
  repair_supplier             String?   @db.VarChar(10)
  free_repair                 Boolean?                   @default(false)
  free_repair_by              String?   @db.Char(7)
  re_repairing                Boolean?
  problem_collect             Boolean?
  problem_collect_staff       String?   @db.Char(7)
  problem_collect_reason      String?
  client_reply_quotation      Boolean?                   @default(false)
  refer_inhouse_code          String?   @db.Char(7)
  sold_equipment              Boolean?                   @default(false)
  incentive_point             Float?
  incentive_staff             String?   @db.Char(7)
  closed_date                 DateTime? @db.Date
  incentive_date              DateTime? @db.Date
  qc_success                  Boolean?
  qc_staff                    String?   @db.Char(7)
  dispose_handover_by         String?   @db.Char(7)
  dispose_handover_datetime   DateTime? @db.Timestamp(6)
  payment_confirmed           Boolean?                   @default(false)
  wait_payment                Boolean?                   @default(false)
  adnormal_damage             Boolean?                   @default(false)
  pi_number                   String?   @db.VarChar(50)
  original_sr_number          String?   @db.Char(8)
  renew_machine               Boolean?                   @default(false)
  stock_out_code              String?   @db.Char(8)
  @@map("li_in_house_record")
}
```

## li_in_house_record_action

> 行数未知 · 15 列 · 主键 `in_house_record_code, code`

```prisma
model LiInHouseRecordAction {
  in_house_record_code String    @db.Char(7)
  code                 String    @db.Char(8)
  in_house_action_type String?   @db.Char(2)
  start_time           DateTime? @db.Timestamp(6)
  end_time             DateTime? @db.Timestamp(6)
  staff_code           String?   @db.Char(7)
  remarks              String?
  suggest_trade_in     Boolean                    @default(false)
  trade_in_reason      String?   @db.VarChar(250)
  quotation_num        String?   @db.VarChar(30)
  problem_delivery_sr  String?   @db.Char(8)
  delivery_staff_code  String?   @db.Char(7)
  roll_back            Boolean?
  pi_number            String?   @db.VarChar(50)
  dn_num               String?   @db.VarChar(50)
  @@id([in_house_record_code, code])
  @@map("li_in_house_record_action")
}
```

## li_in_house_record_file

> 行数未知 · 6 列 · 主键 `code`

```prisma
model LiInHouseRecordFile {
  in_house_record_code String    @db.Char(7)
  code                 String    @db.Char(8)      @id
  file_desc            String?   @db.VarChar(200)
  file_name            String?   @db.VarChar(200)
  upload_by            String?   @db.Char(7)
  upload_datetime      DateTime? @db.Timestamp(6)
  @@map("li_in_house_record_file")
}
```

## li_in_house_record_in_out

> 行数未知 · 6 列 · 主键 `in_house_record_code, code, in_house`

```prisma
model LiInHouseRecordInOut {
  in_house_record_code String    @db.Char(7)
  code                 Int
  in_out_time          DateTime? @db.Timestamp(6)
  in_house             Boolean
  staff_code           String?   @db.Char(7)
  remarks              String?
  @@id([in_house_record_code, code, in_house])
  @@map("li_in_house_record_in_out")
}
```

## li_in_house_record_lock

> 行数未知 · 2 列 · 主键 `code`

```prisma
model LiInHouseRecordLock {
  code     String    @db.Char(7)      @id
  datetime DateTime? @db.Timestamp(6)
  @@map("li_in_house_record_lock")
}
```

## li_in_house_status_history

> 行数未知 · 6 列 · 主键 `code`

```prisma
model LiInHouseStatusHistory {
  code         String    @db.Char(36)     @id
  history_date DateTime? @db.Timestamp(6)
  inhouse_code String?   @db.Char(7)
  status_type  String?   @db.Char(2)
  status       String?   @db.Char(2)
  staff_code   String?   @db.Char(7)
  @@index([history_date, inhouse_code, status_type, status])
  @@map("li_in_house_status_history")
}
```

## li_in_house_wait_part

> 行数未知 · 6 列 · 主键 `code`

```prisma
model LiInHouseWaitPart {
  in_house_record_code String?  @db.Char(7)
  code                 String   @db.Char(8)     @id
  part_code            String?  @db.VarChar(16)
  qty                  Int?
  remarks              String?
  confirm_qty          Int?
  @@map("li_in_house_wait_part")
}
```

## li_inhouse_quot_status

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiInhouseQuotStatus {
  code     String   @db.Char(2)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("li_inhouse_quot_status")
}
```

## li_inhouse_repair_status

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiInhouseRepairStatus {
  code     String   @db.Char(2)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("li_inhouse_repair_status")
}
```

## li_inhouse_status

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiInhouseStatus {
  code     String   @db.Char(2)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("li_inhouse_status")
}
```

## li_io_import

> 行数未知 · 5 列 · 主键 `code`

```prisma
model LiIoImport {
  code                 String    @db.Char(8)      @id
  data_type            String?   @db.Char(2)
  io_date              DateTime? @db.Date
  filename             String?   @db.VarChar(40)
  last_modify_datetime DateTime? @db.Timestamp(6)
  @@map("li_io_import")
}
```

## li_item

> 行数未知 · 25 列 · 主键 `key_code`

```prisma
model LiItem {
  key_code                String    @db.Char(8)      @id
  serial_num              String?   @db.VarChar(100)
  model_code              String?   @db.VarChar(16)
  date_in_office          DateTime? @db.Date
  date_out_stock          DateTime? @db.Date
  out_stock_by            String?   @db.Char(7)
  end_date                DateTime? @db.Date
  status                  String?   @db.Char(2)
  remarks                 String?
  supplier_dn             String?   @db.VarChar(20)
  supplier_dn_key_code    String?   @db.Char(8)
  provided_by             String?   @db.Char(2)
  write_off_code          String?   @db.Char(8)
  waiting_approval        Boolean?
  item_type               String?   @db.Char(2)
  supplier_warranty_start DateTime? @db.Date
  supplier_warranty_end   DateTime? @db.Date
  demo_unit               Boolean?
  fixed_asset_num         String?   @db.VarChar(20)
  office_location         String?   @db.VarChar(30)
  equipment_num           String?   @db.Char(6)
  client_code             String?   @db.Char(6)
  document_type           String?   @db.Char(2)
  document_num            String?   @db.VarChar(8)
  last_status             String?   @db.Char(2)
  @@unique([model_code, serial_num])
  @@map("li_item")
}
```

**外键**

- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_item_other_serial

> 行数未知 · 2 列 · 主键 `item_key_code, serial_num`

```prisma
model LiItemOtherSerial {
  item_key_code String   @db.Char(8)
  serial_num    String   @db.VarChar(100)
  @@id([item_key_code, serial_num])
  @@map("li_item_other_serial")
}
```

**外键**

- `FOREIGN KEY (item_key_code) REFERENCES li_item(key_code)`

## li_item_rfid_tag

> 行数未知 · 3 列 · 主键 `item_key_code, tag_code`

```prisma
model LiItemRfidTag {
  item_key_code String   @db.Char(8)
  tag_code      String   @db.VarChar(20)
  tag_serial    String?  @db.VarChar(20)
  @@id([item_key_code, tag_code])
  @@map("li_item_rfid_tag")
}
```

**外键**

- `FOREIGN KEY (item_key_code) REFERENCES li_item(key_code)`

## li_item_source

> 行数未知 · 11 列 · 主键 `key_code`

```prisma
model LiItemSource {
  key_code             String    @db.Char(8)      @id
  item_source_type     String?   @db.Char(2)
  client_code          String?   @db.Char(6)
  desc1                String?   @db.VarChar(255)
  create_staff         String?   @db.Char(7)
  create_date          DateTime? @db.Timestamp(6)
  remarks              String?
  account_approved_by  String?   @db.Char(7)
  account_approved_on  DateTime? @db.Timestamp(6)
  warranty_approved_by String?   @db.Char(7)
  warranty_approved_on DateTime? @db.Timestamp(6)
  @@map("li_item_source")
}
```

**外键**

- `FOREIGN KEY (account_approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (warranty_approved_by) REFERENCES mn_staff(code)`

## li_item_source_item

> 行数未知 · 11 列 · 主键 `key_code, line`

```prisma
model LiItemSourceItem {
  key_code                String    @db.Char(8)
  model_code              String    @db.VarChar(16)
  serial_num              String?   @db.VarChar(100)
  warranty_end_date       DateTime? @db.Date
  include_parts           Boolean?
  item_key_code           String?   @db.Char(8)
  line                    Int       @db.SmallInt
  supplier_code           String?   @db.VarChar(10)
  supplier_warranty_start DateTime? @db.Date
  supplier_warranty_end   DateTime? @db.Date
  qty                     Int?      @db.SmallInt
  @@id([key_code, line])
  @@map("li_item_source_item")
}
```

**外键**

- `FOREIGN KEY (key_code) REFERENCES li_item_source(key_code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_item_status_history

> 行数未知 · 9 列 · 主键 `code`

```prisma
model LiItemStatusHistory {
  code          String    @db.Char(8)      @id
  item_key_code String?   @db.Char(8)
  item_type     String?   @db.Char(2)
  item_status   String?   @db.Char(2)
  client_code   String?   @db.Char(6)
  document_type String?   @db.Char(2)
  document_code String?   @db.VarChar(10)
  staff_code    String?   @db.Char(7)
  history_date  DateTime? @db.Timestamp(6)
  @@map("li_item_status_history")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (item_key_code) REFERENCES li_item(key_code)`
- `FOREIGN KEY (staff_code) REFERENCES mn_staff(code)`

## li_job_list

> 行数未知 · 17 列 · 主键 `job_id`

```prisma
model LiJobList {
  job_id         String    @db.Char(8)      @id
  job_type       String?   @db.Char(2)
  job_title      String?   @db.VarChar(200)
  status         String?   @db.Char(1)
  created_staff  String?   @db.Char(7)
  create_date    DateTime? @db.Timestamp(6)
  modified_staff String?   @db.Char(7)
  modified_date  DateTime? @db.Timestamp(6)
  requested_by   String?   @db.Char(7)
  approved_by    String?   @db.Char(7)
  comfirmed_by   String?   @db.Char(7)
  handle_staff1  String?   @db.Char(7)
  target_date    DateTime? @db.Date
  client_name    String?   @db.VarChar(200)
  job_desc       String?
  remarks        String?
  handle_staff2  String?   @db.Char(7)
  @@map("li_job_list")
}
```

**外键**

- `FOREIGN KEY (approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (comfirmed_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (created_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (handle_staff1) REFERENCES mn_staff(code)`
- `FOREIGN KEY (modified_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (requested_by) REFERENCES mn_staff(code)`

## li_job_list_attachment

> 行数未知 · 6 列 · 无主键

```prisma
model LiJobListAttachment {
  job_id     String    @db.Char(8)
  file_index Int       @db.SmallInt
  file_desc  String?   @db.VarChar(250)
  file_date  DateTime? @db.Date
  file_by    String?   @db.Char(7)
  file_name  String?   @db.VarChar(200)
  @@map("li_job_list_attachment")
}
```

**外键**

- `FOREIGN KEY (file_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (job_id) REFERENCES li_job_list(job_id)`

## li_job_order

> 行数未知 · 28 列 · 主键 `job_number`

```prisma
model LiJobOrder {
  job_number         String    @db.Char(10)     @id
  create_staff       String?   @db.Char(7)
  create_time        DateTime? @db.Timestamp(6)
  last_modify_by     String?   @db.Char(7)
  job_type           String?   @db.Char(2)
  client_code        String?   @db.Char(6)
  contact            String?   @db.VarChar(200)
  tel                String?   @db.VarChar(20)
  problem            String?
  action_type        String?   @db.Char(2)
  act_staff          String?   @db.Char(7)
  arr_est_time       DateTime? @db.Timestamp(6)
  status             String?   @db.Char(1)
  urgent             Boolean?
  call_time          DateTime? @db.Timestamp(6)
  not_charge         Boolean?
  follow_job_number  String?   @db.Char(10)
  closed_by          String?   @db.Char(7)
  closed_on          DateTime? @db.Timestamp(6)
  job_level1         Float?
  job_level2         Float?
  job_level3         Float?
  job_level4         Float?
  job_level5         Float?
  not_charge_staff   String?   @db.Char(7)
  cancel_void_reason String?
  job_priority       Int?      @db.SmallInt
  client_order_no    String?   @db.VarChar(50)
  @@index([job_type])
  @@index([status])
  @@map("li_job_order")
}
```

**外键**

- `FOREIGN KEY (act_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (follow_job_number) REFERENCES li_job_order(job_number)`
- `FOREIGN KEY (last_modify_by) REFERENCES mn_staff(code)`

## li_job_order_file

> 行数未知 · 6 列 · 主键 `job_order_code, code`

```prisma
model LiJobOrderFile {
  job_order_code  String    @db.Char(10)
  code            String    @db.Char(8)
  file_desc       String?   @db.VarChar(200)
  file_name       String?   @db.VarChar(200)
  upload_by       String?   @db.Char(7)
  upload_datetime DateTime? @db.Timestamp(6)
  @@id([job_order_code, code])
  @@map("li_job_order_file")
}
```

## li_job_order_item

> 行数未知 · 2 列 · 主键 `job_number, sr_number`

```prisma
model LiJobOrderItem {
  job_number String   @db.Char(10)
  sr_number  String   @db.Char(8)
  @@id([job_number, sr_number])
  @@map("li_job_order_item")
}
```

**外键**

- `FOREIGN KEY (job_number) REFERENCES li_job_order(job_number)`
- `FOREIGN KEY (sr_number) REFERENCES li_service_record(sr_number)`

## li_lang_text

> 行数未知 · 5 列 · 主键 `table_name, table_key, lang_type`

```prisma
model LiLangText {
  table_name   String   @db.VarChar(60)
  table_key    String   @db.VarChar(60)
  lang_type    String   @db.VarChar(20)
  default_lang Boolean?
  data         String?
  @@id([table_name, table_key, lang_type])
  @@map("li_lang_text")
}
```

## li_location

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiLocation {
  code     String   @db.Char(8)     @id
  desc1    String?  @db.VarChar(30)
  desc2    String?  @db.VarChar(30)
  @@map("li_location")
}
```

## li_ma_quotation

> 行数未知 · 27 列 · 主键 `quotation_code`

```prisma
model LiMaQuotation {
  quotation_code       String    @db.VarChar(16)  @id
  active               Boolean?
  printed              Boolean?
  status               String?   @db.Char(1)
  ma_code              String?   @db.VarChar(7)
  ma_start_date        DateTime? @db.Date
  ma_end_date          DateTime? @db.Date
  validity_date        DateTime? @db.Date
  client_code          String?   @db.Char(6)
  pi_number            String?   @db.VarChar(50)
  representative       String?   @db.VarChar(100)
  representative_title String?   @db.VarChar(100)
  created_by           String?   @db.Char(7)
  created_on           DateTime? @db.Timestamp(6)
  confirmed_by         String?   @db.Char(7)
  confirmed_on         DateTime? @db.Timestamp(6)
  signed_by            String?   @db.Char(7)
  signed_on            DateTime? @db.Timestamp(6)
  rejected_by          String?   @db.Char(7)
  rejected_on          DateTime? @db.Timestamp(6)
  lang_type            String?   @db.VarChar(20)
  date_format          String?   @db.VarChar(50)
  remark               String?
  client_address       String?   @db.VarChar(255)
  contract_number      String?   @db.VarChar(255)
  voided_by            String?   @db.Char(7)
  voided_on            DateTime? @db.Date
  @@map("li_ma_quotation")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (confirmed_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (rejected_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (signed_by) REFERENCES mn_staff(code)`

## li_ma_quotation_contact

> 行数未知 · 8 列 · 主键 `quotation_code, sequence`

```prisma
model LiMaQuotationContact {
  quotation_code String   @db.VarChar(16)
  sequence       Int      @db.SmallInt
  contact_type   String?  @db.Char(1)
  name           String?  @db.VarChar(60)
  tel            String?  @db.VarChar(20)
  fax            String?  @db.VarChar(20)
  mobile         String?  @db.VarChar(20)
  email          String?  @db.VarChar(60)
  @@id([quotation_code, sequence])
  @@map("li_ma_quotation_contact")
}
```

**外键**

- `FOREIGN KEY (quotation_code) REFERENCES li_ma_quotation(quotation_code)`

## li_ma_quotation_discount

> 行数未知 · 5 列 · 主键 `quotation_code, sequence`

```prisma
model LiMaQuotationDiscount {
  quotation_code                 String   @db.VarChar(16)
  sequence                       Int      @db.SmallInt
  discount_desc                  String?  @db.VarChar(200)
  discount_price                 Float?
  quotation_selection_group_code String?  @db.Char(8)
  @@id([quotation_code, sequence])
  @@map("li_ma_quotation_discount")
}
```

**外键**

- `FOREIGN KEY (quotation_code) REFERENCES li_ma_quotation(quotation_code)`

## li_ma_quotation_file

> 行数未知 · 6 列 · 主键 `quotation_code, code`

```prisma
model LiMaQuotationFile {
  quotation_code  String    @db.VarChar(16)
  code            String    @db.Char(8)
  file_desc       String?   @db.VarChar(200)
  file_name       String?   @db.VarChar(200)
  upload_by       String?   @db.Char(7)
  upload_datetime DateTime? @db.Timestamp(6)
  @@id([quotation_code, code])
  @@map("li_ma_quotation_file")
}
```

**外键**

- `FOREIGN KEY (quotation_code) REFERENCES li_ma_quotation(quotation_code)`
- `FOREIGN KEY (upload_by) REFERENCES mn_staff(code)`

## li_ma_quotation_group

> 行数未知 · 6 列 · 主键 `quotation_code, sequence`

```prisma
model LiMaQuotationGroup {
  quotation_code                 String   @db.VarChar(16)
  sequence                       Int      @db.SmallInt
  quotation_group_code           String?  @db.Char(8)
  quotation_group_item_code      String?  @db.Char(8)
  quotation_selection_group_code String?  @db.Char(8)
  open_desc                      String?
  @@id([quotation_code, sequence])
  @@map("li_ma_quotation_group")
}
```

**外键**

- `FOREIGN KEY (quotation_code) REFERENCES li_ma_quotation(quotation_code)`

## li_ma_quotation_item

> 行数未知 · 23 列 · 主键 `quotation_code, sequence`

```prisma
model LiMaQuotationItem {
  quotation_code                String    @db.VarChar(16)
  sequence                      Int       @db.SmallInt
  quotation_group_item_code     String?   @db.Char(8)
  item_type                     String?   @db.Char(1)
  item_key_code                 String?   @db.Char(8)
  model_code                    String?   @db.VarChar(16)
  item_desc                     String?   @db.VarChar(200)
  warranty_type                 String?   @db.Char(2)
  qty                           Int?      @db.SmallInt
  unit_price                    Float?
  discounted_unit_price         Float?
  remark                        String?
  last_warranty_end_date        DateTime? @db.Date
  original_unit_price           Float?                     @default(0)
  quotation_group_item_sequence Int?
  version                       String?   @db.VarChar(20)
  licence_code                  String?   @db.VarChar(7)
  model_ma_code                 String?   @db.Char(8)
  software_qty                  Int?      @db.SmallInt
  add_date                      DateTime? @db.Date
  software_add_code             String?   @db.Char(8)
  prorated                      Boolean?
  under_delivery                Boolean?
  @@id([quotation_code, sequence])
  @@map("li_ma_quotation_item")
}
```

**外键**

- `FOREIGN KEY (item_key_code) REFERENCES li_item(key_code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`
- `FOREIGN KEY (quotation_code) REFERENCES li_ma_quotation(quotation_code)`

## li_ma_quotation_open_item

> 行数未知 · 7 列 · 主键 `code`

```prisma
model LiMaQuotationOpenItem {
  code                  String   @db.Char(8)      @id
  desc1                 String?  @db.VarChar(200)
  desc2                 String?  @db.VarChar(200)
  unit_price            Float?
  discounted_unit_price Float?
  active                Boolean?                  @default(false)
  remark                String?
  @@map("li_ma_quotation_open_item")
}
```

## li_ma_quotation_payment

> 行数未知 · 6 列 · 主键 `quotation_code, sequence`

```prisma
model LiMaQuotationPayment {
  quotation_code                 String   @db.VarChar(16)
  sequence                       Int      @db.SmallInt
  percentage                     Float?
  period                         Float?
  pay_amount                     Float?                   @default(0)
  quotation_selection_group_code String?  @db.Char(8)
  @@id([quotation_code, sequence])
  @@map("li_ma_quotation_payment")
}
```

**外键**

- `FOREIGN KEY (quotation_code) REFERENCES li_ma_quotation(quotation_code)`

## li_ma_quotation_seito_contact

> 行数未知 · 9 列 · 主键 `code`

```prisma
model LiMaQuotationSeitoContact {
  code     String   @db.Char(8)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  tel      String?  @db.VarChar(20)
  fax      String?  @db.VarChar(20)
  mobile   String?  @db.VarChar(20)
  email    String?  @db.VarChar(60)
  active   Boolean?                  @default(false)
  priority Int?     @db.SmallInt     @default(0)
  @@map("li_ma_quotation_seito_contact")
}
```

## li_manual_io

> 行数未知 · 9 列 · 主键 `code`

```prisma
model LiManualIo {
  code            String    @db.Char(8)      @id
  io_code         String?   @db.Char(8)
  io_date         DateTime? @db.Date
  io_type         String?   @db.Char(1)
  io_datetime     DateTime? @db.Timestamp(6)
  staff           String?   @db.Char(7)
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  remark          String?
  @@map("li_manual_io")
}
```

## li_model

> 行数未知 · 48 列 · 主键 `code`

```prisma
model LiModel {
  code                           String    @db.VarChar(16)  @id
  desc1                          String?   @db.VarChar(200)
  desc2                          String?   @db.VarChar(200)
  brand_code                     String?   @db.VarChar(10)
  equipment_type_code            String?   @db.VarChar(16)
  version                        String?   @db.VarChar(20)
  stock                          Int?      @db.SmallInt
  start_date                     DateTime? @db.Date
  discontinue_date               DateTime? @db.Date
  min_stock                      Int?      @db.SmallInt
  max_stock                      Int?      @db.SmallInt
  active_level                   Int?      @db.SmallInt
  remarks                        String?
  warranty_month                 Int?      @db.SmallInt
  large_file_name                String?   @db.VarChar(200)
  small_file_name                String?   @db.VarChar(200)
  standard_selling_price         Float?
  max_discount                   Float?
  warranty_start_equal_start_use Boolean?
  need_rfid                      Boolean?
  reserve_stock                  Int?      @db.SmallInt
  onloan_stock                   Int?      @db.SmallInt
  require_serial                 Boolean?
  inhouse_stock                  Int?                       @default(0)
  demo_unit                      Boolean?
  power_consumption              Int?      @db.SmallInt
  dimension_height               Int?      @db.SmallInt
  dimension_width                Int?      @db.SmallInt
  dimension_depth                Int?      @db.SmallInt
  power_count                    Int?      @db.SmallInt
  utp_count                      Int?      @db.SmallInt
  project_remarks                String?
  damage_rank                    Float?
  verify_by                      String?   @db.Char(7)
  verify_on                      DateTime? @db.Timestamp(6)
  required_height                Int?      @db.SmallInt
  required_width                 Int?      @db.SmallInt
  required_depth                 Int?      @db.SmallInt
  not_use_in_new_ref             Boolean?
  delivery_points                Float?                     @default(0)
  pm_points                      Float?                     @default(0)
  inhouse_points                 Float?                     @default(0)
  seito_module                   Int?      @db.SmallInt
  ma_labour_only                 Float?                     @default(0)
  ma_labour_part                 Float?                     @default(0)
  ma_gift                        Boolean?                   @default(false)
  ma_remark                      String?                    @default(dbgenerated("''::text"))
  subscription_type              Int?      @db.SmallInt
  @@map("li_model")
}
```

**外键**

- `FOREIGN KEY (brand_code) REFERENCES li_brand(code)`
- `FOREIGN KEY (equipment_type_code) REFERENCES li_equipment_type(code)`

## li_model_file

> 行数未知 · 6 列 · 主键 `model_code, file_index`

```prisma
model LiModelFile {
  model_code String    @db.VarChar(16)
  file_index Int       @db.SmallInt
  file_desc  String?   @db.VarChar(200)
  file_date  DateTime? @db.Timestamp(6)
  file_by    String?   @db.Char(7)
  file_name  String?   @db.VarChar(200)
  @@id([model_code, file_index])
  @@map("li_model_file")
}
```

**外键**

- `FOREIGN KEY (file_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_model_ma

> 行数未知 · 8 列 · 主键 `model_code, model_ma_code`

```prisma
model LiModelMa {
  model_code    String   @db.VarChar(16)
  model_ma_code String   @db.Char(8)
  version       String?  @db.VarChar(20)
  user_from     Int?     @db.SmallInt
  user_to       Int?     @db.SmallInt
  ma_price      Float?
  desc1         String?  @db.VarChar(200)
  desc2         String?  @db.VarChar(200)
  @@id([model_code, model_ma_code])
  @@map("li_model_ma")
}
```

**外键**

- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_onloan_transfer

> 行数未知 · 8 列 · 主键 `onloan_transfer_code`

```prisma
model LiOnloanTransfer {
  onloan_transfer_code String    @db.Char(8)      @id
  from_client_code     String?   @db.Char(6)
  to_client_code       String?   @db.Char(6)
  approved_by          String?   @db.Char(7)
  approved_on          DateTime? @db.Timestamp(6)
  remarks              String?
  created_by           String?   @db.Char(7)
  created_on           DateTime? @db.Timestamp(6)
  @@map("li_onloan_transfer")
}
```

**外键**

- `FOREIGN KEY (approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (from_client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (to_client_code) REFERENCES li_client(code)`

## li_onloan_transfer_item

> 行数未知 · 9 列 · 主键 `onloan_transfer_code, line`

```prisma
model LiOnloanTransferItem {
  onloan_transfer_code String    @db.Char(8)
  line                 Int
  model_code           String    @db.VarChar(16)
  serial_num           String?   @db.VarChar(100)
  qty                  Int
  warranty_end_date    DateTime? @db.Date
  include_parts        Boolean                    @default(false)
  item_key_code        String?   @db.Char(8)
  onloan_date          DateTime? @db.Date
  @@id([onloan_transfer_code, line])
  @@map("li_onloan_transfer_item")
}
```

**外键**

- `FOREIGN KEY (onloan_transfer_code) REFERENCES li_onloan_transfer(onloan_transfer_code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_part

> 行数未知 · 24 列 · 主键 `code`

```prisma
model LiPart {
  code                     String    @db.VarChar(16)  @id
  desc1                    String?   @db.VarChar(200)
  desc2                    String?   @db.VarChar(200)
  supplier_code            String?   @db.VarChar(10)
  version                  String?   @db.VarChar(20)
  stock                    Int?      @db.SmallInt
  start_date               DateTime? @db.Date
  discontinue_date         DateTime? @db.Date
  min_stock                Int?      @db.SmallInt
  max_stock                Int?      @db.SmallInt
  active_level             Int?      @db.SmallInt
  remarks                  String?
  warranty_month           Int?      @db.SmallInt
  large_file_name          String?   @db.VarChar(200)
  small_file_name          String?   @db.VarChar(200)
  standard_selling_price   Float?
  max_discount             Float?
  cost                     Float?
  free_ma_not_include_part Boolean?                   @default(false)
  charge_ma_include_part   Boolean?
  serviceman_std_level     Int?      @db.SmallInt     @default(0)
  delivery_points          Float?                     @default(0)
  pm_points                Float?                     @default(0)
  inhouse_points           Float?                     @default(0)
  @@map("li_part")
}
```

**外键**

- `FOREIGN KEY (supplier_code) REFERENCES li_supplier(code)`

## li_part_bill_status

> 行数未知 · 14 列 · 主键 `code`

```prisma
model LiPartBillStatus {
  code                 String    @db.Char(36)     @id
  client_code          String?   @db.Char(6)
  document_type        String?   @db.Char(2)
  document_key         String?   @db.VarChar(36)
  record_key           String?   @db.VarChar(36)
  repair_item_key_code String?   @db.Char(8)
  repair_part_code     String?   @db.VarChar(16)
  repair_datetime      DateTime? @db.Timestamp(6)
  part_code            String?   @db.VarChar(16)
  qty                  Int?
  bill_status          String?   @db.Char(2)
  updated_by           String?   @db.Char(7)
  updated_on           DateTime? @db.Timestamp(6)
  remark               String?   @db.VarChar(200)
  @@index([part_code])
  @@index([repair_datetime])
  @@map("li_part_bill_status")
}
```

## li_part_item

> 行数未知 · 2 列 · 主键 `part_code, model_code`

```prisma
model LiPartItem {
  part_code  String   @db.VarChar(16)
  model_code String   @db.VarChar(16)
  @@id([part_code, model_code])
  @@map("li_part_item")
}
```

**外键**

- `FOREIGN KEY (model_code) REFERENCES li_model(code)`
- `FOREIGN KEY (part_code) REFERENCES li_part(code)`

## li_part_serviceman

> 行数未知 · 4 列 · 主键 `serviceman_code, part_code`

```prisma
model LiPartServiceman {
  serviceman_code String   @db.Char(7)
  part_code       String   @db.VarChar(16)
  qty             Int?
  onloan_qty      Int?
  @@id([serviceman_code, part_code])
  @@map("li_part_serviceman")
}
```

**外键**

- `FOREIGN KEY (part_code) REFERENCES li_part(code)`
- `FOREIGN KEY (serviceman_code) REFERENCES mn_staff(code)`

## li_part_stock_in

> 行数未知 · 12 列 · 主键 `code`

```prisma
model LiPartStockIn {
  code          String    @db.Char(8)      @id
  supplier_code String?   @db.VarChar(10)
  dn_num        String?   @db.VarChar(20)
  delivery_date DateTime? @db.Date
  file_name     String?   @db.Char(200)
  po_num        String?   @db.VarChar(20)
  create_staff  String?   @db.Char(7)
  create_date   DateTime? @db.Timestamp(6)
  is_confirm    Boolean?                   @default(false)
  confirm_staff String?   @db.Char(7)
  confirm_date  DateTime? @db.Timestamp(6)
  remark        String?
  @@map("li_part_stock_in")
}
```

**外键**

- `FOREIGN KEY (supplier_code) REFERENCES li_supplier(code)`

## li_part_stock_in_assign_ih

> 行数未知 · 4 列 · 主键 `part_stock_in_code, part_code, inhouse_code`

```prisma
model LiPartStockInAssignIh {
  part_stock_in_code String   @db.Char(8)
  part_code          String   @db.VarChar(16)
  inhouse_code       String   @db.VarChar(7)
  qty                Int?
  @@id([part_stock_in_code, part_code, inhouse_code])
  @@map("li_part_stock_in_assign_ih")
}
```

**外键**

- `FOREIGN KEY (part_code) REFERENCES li_part(code)`
- `FOREIGN KEY (part_stock_in_code) REFERENCES li_part_stock_in(code)`

## li_part_stock_in_item

> 行数未知 · 5 列 · 主键 `part_stock_in_code, part_code`

```prisma
model LiPartStockInItem {
  part_stock_in_code String    @db.Char(8)
  part_code          String    @db.VarChar(16)
  qty                Int?
  warranty_expiry    DateTime? @db.Date
  unit_price         Float?
  @@id([part_stock_in_code, part_code])
  @@map("li_part_stock_in_item")
}
```

**外键**

- `FOREIGN KEY (part_code) REFERENCES li_part(code)`
- `FOREIGN KEY (part_stock_in_code) REFERENCES li_part_stock_in(code)`

## li_part_stock_out

> 行数未知 · 11 列 · 主键 `key_code`

```prisma
model LiPartStockOut {
  key_code            String    @db.Char(8)      @id
  desc1               String?   @db.VarChar(255)
  create_staff        String?   @db.Char(7)
  create_date         DateTime? @db.Timestamp(6)
  receive_staff       String?   @db.Char(7)
  remarks             String?
  approved_by         String?   @db.Char(7)
  approved_on         DateTime? @db.Timestamp(6)
  signature_on        DateTime? @db.Timestamp(6)
  reference_num       String?   @db.VarChar(30)
  part_stock_out_type String?   @db.Char(2)
  @@map("li_part_stock_out")
}
```

**外键**

- `FOREIGN KEY (approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (receive_staff) REFERENCES mn_staff(code)`

## li_part_stock_out_item

> 行数未知 · 3 列 · 主键 `key_code, part_code`

```prisma
model LiPartStockOutItem {
  key_code  String   @db.Char(8)
  part_code String   @db.VarChar(16)
  qty       Int?     @db.SmallInt
  @@id([key_code, part_code])
  @@map("li_part_stock_out_item")
}
```

**外键**

- `FOREIGN KEY (key_code) REFERENCES li_part_stock_out(key_code)`
- `FOREIGN KEY (part_code) REFERENCES li_part(code)`

## li_part_writeoff

> 行数未知 · 7 列 · 主键 `key_code`

```prisma
model LiPartWriteoff {
  key_code    String    @db.Char(8)      @id
  created_by  String?   @db.Char(7)
  created_on  DateTime? @db.Timestamp(6)
  reason      String?   @db.VarChar(3)
  remark      String?
  approved_by String?   @db.Char(7)
  approved_on DateTime? @db.Timestamp(6)
  @@map("li_part_writeoff")
}
```

**外键**

- `FOREIGN KEY (approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`

## li_part_writeoff_item

> 行数未知 · 3 列 · 主键 `part_writeoff_code, part_code`

```prisma
model LiPartWriteoffItem {
  part_writeoff_code String   @db.Char(8)
  part_code          String   @db.VarChar(16)
  qty                Int?     @db.SmallInt
  @@id([part_writeoff_code, part_code])
  @@map("li_part_writeoff_item")
}
```

**外键**

- `FOREIGN KEY (part_writeoff_code) REFERENCES li_part_writeoff(key_code)`
- `FOREIGN KEY (part_code) REFERENCES li_part(code)`

## li_position

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiPosition {
  code     String   @db.Char(3)     @id
  desc1    String?  @db.VarChar(30)
  desc2    String?  @db.VarChar(30)
  @@map("li_position")
}
```

## li_potential_client

> 行数未知 · 31 列 · 主键 `code`

```prisma
model LiPotentialClient {
  code                  String    @db.Char(10)     @id
  potential_client_type String?   @db.Char(1)
  status                String?   @db.Char(1)
  source                String?   @db.Char(1)
  salesman              String?   @db.Char(7)
  seito_office_code     String?   @db.Char(6)
  office_name1          String?   @db.VarChar(200)
  office_name2          String?   @db.VarChar(200)
  office_tel            String?   @db.VarChar(30)
  office_fax            String?   @db.VarChar(20)
  office_address1       String?   @db.VarChar(60)
  office_address2       String?   @db.VarChar(60)
  office_address3       String?   @db.VarChar(60)
  office_region         String?   @db.Char(3)
  office_country        String?   @db.Char(3)
  bussiness_type        String?   @db.Char(2)
  shop_name1            String?   @db.VarChar(200)
  shop_name2            String?   @db.VarChar(200)
  shop_tel              String?   @db.VarChar(30)
  shop_fax              String?   @db.VarChar(20)
  shop_address1         String?   @db.VarChar(60)
  shop_address2         String?   @db.VarChar(60)
  shop_address3         String?   @db.VarChar(60)
  shop_region           String?   @db.Char(3)
  shop_country          String?   @db.Char(3)
  requirement           String?
  remarks               String?
  created_by            String?   @db.Char(7)
  created_on            DateTime? @db.Timestamp(6)
  last_modified_by      String?   @db.Char(7)
  last_modified_on      DateTime? @db.Timestamp(6)
  @@map("li_potential_client")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (last_modified_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (office_country) REFERENCES mn_country(code)`
- `FOREIGN KEY (office_region) REFERENCES mn_region(code)`
- `FOREIGN KEY (salesman) REFERENCES mn_staff(code)`
- `FOREIGN KEY (shop_country) REFERENCES mn_country(code)`
- `FOREIGN KEY (shop_region) REFERENCES mn_region(code)`

## li_potential_client_contact

> 行数未知 · 10 列 · 主键 `potential_client_code, sequence`

```prisma
model LiPotentialClientContact {
  potential_client_code String   @db.Char(10)
  sequence              Int      @db.SmallInt
  name                  String?  @db.VarChar(60)
  tel                   String?  @db.VarChar(20)
  mobile                String?  @db.VarChar(20)
  fax                   String?  @db.VarChar(20)
  email                 String?  @db.VarChar(60)
  position              String?  @db.VarChar(200)
  main_contact          Boolean?                  @default(false)
  office                Boolean?                  @default(false)
  @@id([potential_client_code, sequence])
  @@map("li_potential_client_contact")
}
```

**外键**

- `FOREIGN KEY (potential_client_code) REFERENCES li_potential_client(code)`

## li_potential_client_file

> 行数未知 · 6 列 · 主键 `potential_client_code, code`

```prisma
model LiPotentialClientFile {
  potential_client_code String    @db.Char(10)
  code                  String    @db.Char(8)
  file_desc             String?   @db.VarChar(200)
  file_name             String?   @db.VarChar(200)
  upload_by             String?   @db.Char(7)
  upload_datetime       DateTime? @db.Timestamp(6)
  @@id([potential_client_code, code])
  @@map("li_potential_client_file")
}
```

**外键**

- `FOREIGN KEY (potential_client_code) REFERENCES li_potential_client(code)`
- `FOREIGN KEY (upload_by) REFERENCES mn_staff(code)`

## li_potential_client_history

> 行数未知 · 5 列 · 主键 `potential_client_code, code`

```prisma
model LiPotentialClientHistory {
  potential_client_code String    @db.Char(10)
  code                  String    @db.Char(8)
  created_by            String?   @db.Char(7)
  created_on            DateTime? @db.Timestamp(6)
  remarks               String?
  @@id([potential_client_code, code])
  @@map("li_potential_client_history")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (potential_client_code) REFERENCES li_potential_client(code)`

## li_problem_cause

> 行数未知 · 5 列 · 主键 `code`

```prisma
model LiProblemCause {
  code     String   @db.Char(8)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  inactive Boolean?                  @default(false)
  remarks  String?
  @@map("li_problem_cause")
}
```

## li_problem_group

> 行数未知 · 5 列 · 主键 `code`

```prisma
model LiProblemGroup {
  code     String   @db.Char(8)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  inactive Boolean?                  @default(false)
  remarks  String?
  @@map("li_problem_group")
}
```

## li_problem_group_item

> 行数未知 · 4 列 · 主键 `problem_group_code, problem_set_code`

```prisma
model LiProblemGroupItem {
  problem_group_code String   @db.Char(8)
  problem_set_code   String   @db.Char(8)
  inactive           Boolean?             @default(false)
  remarks            String?
  @@id([problem_group_code, problem_set_code])
  @@map("li_problem_group_item")
}
```

**外键**

- `FOREIGN KEY (problem_group_code) REFERENCES li_problem_group(code)`
- `FOREIGN KEY (problem_set_code) REFERENCES li_problem_set(code)`

## li_problem_set

> 行数未知 · 5 列 · 主键 `code`

```prisma
model LiProblemSet {
  code     String   @db.Char(8)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  inactive Boolean?                  @default(false)
  remarks  String?
  @@map("li_problem_set")
}
```

## li_problem_set_item

> 行数未知 · 10 列 · 主键 `problem_code`

```prisma
model LiProblemSetItem {
  problem_set_code String?  @db.Char(8)
  problem_code     String   @db.Char(8)      @id
  desc1            String?  @db.VarChar(200)
  level            Int?     @db.SmallInt
  require_detail   Boolean?
  desc2            String?  @db.VarChar(200)
  points           Float?                    @default(0)
  problem_type     String?  @db.Char(2)      @default(dbgenerated("'PR'::bpchar"))
  inactive         Boolean?                  @default(false)
  remarks          String?
  @@map("li_problem_set_item")
}
```

**外键**

- `FOREIGN KEY (problem_set_code) REFERENCES li_problem_set(code)`

## li_project

> 行数未知 · 18 列 · 主键 `code`

```prisma
model LiProject {
  code                     String    @db.Char(9)      @id
  sale_project_code        String?   @db.Char(8)
  project_leader           String?   @db.Char(7)
  team_leader              String?   @db.Char(7)
  start_date               DateTime? @db.Date
  finish_date              DateTime? @db.Date
  created_by               String?   @db.Char(7)
  created_on               DateTime? @db.Timestamp(6)
  remark                   String?
  rnd_job                  String?
  stock_out_date           DateTime? @db.Date
  delivery_date            DateTime? @db.Date
  use_date                 DateTime? @db.Date
  send_update_contact      Boolean?                   @default(false)
  terminal_count           Int?      @db.SmallInt     @default(0)
  printer_count            Int?      @db.SmallInt     @default(0)
  office_install_incentive Float?                     @default(0)
  onsite_install_incentive Float?                     @default(0)
  @@map("li_project")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_leader) REFERENCES mn_staff(code)`
- `FOREIGN KEY (sale_project_code) REFERENCES li_sale_project(code)`
- `FOREIGN KEY (team_leader) REFERENCES mn_staff(code)`

## li_project_contact

> 行数未知 · 9 列 · 主键 `project_code, sequence`

```prisma
model LiProjectContact {
  project_code      String   @db.Char(9)
  sequence          Int      @db.SmallInt
  name              String?  @db.VarChar(60)
  tel               String?  @db.VarChar(20)
  fax               String?  @db.VarChar(20)
  email             String?  @db.VarChar(60)
  position          String?  @db.VarChar(200)
  mobile            String?  @db.VarChar(10)
  shop_main_contact Boolean?                  @default(false)
  @@id([project_code, sequence])
  @@map("li_project_contact")
}
```

**外键**

- `FOREIGN KEY (project_code) REFERENCES li_project(code)`

## li_project_job

> 行数未知 · 5 列 · 主键 `code`

```prisma
model LiProjectJob {
  code                   String    @db.Char(9) @id
  sales_project_job_code String?   @db.Char(8)
  start_date             DateTime? @db.Date
  finish_date            DateTime? @db.Date
  stock_out_date         DateTime? @db.Date
  @@map("li_project_job")
}
```

**外键**

- `FOREIGN KEY (sales_project_job_code) REFERENCES li_sales_project_job(code)`

## li_project_job_client

> 行数未知 · 9 列 · 主键 `project_job_code, client_code`

```prisma
model LiProjectJobClient {
  project_job_code    String    @db.Char(9)
  client_code         String    @db.Char(6)
  non_warranty_client Boolean?                   @default(false)
  contact             String?   @db.VarChar(200)
  contact_tel         String?   @db.VarChar(50)
  start_datetime      DateTime? @db.Timestamp(6)
  finish_datetime     DateTime? @db.Timestamp(6)
  incentive_point     Float?
  remark              String?
  @@id([project_job_code, client_code])
  @@map("li_project_job_client")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (project_job_code) REFERENCES li_project_job(code)`

## li_project_job_client_job

> 行数未知 · 12 列 · 主键 `project_job_code, client_code, job_index`

```prisma
model LiProjectJobClientJob {
  project_job_code        String    @db.Char(9)
  client_code             String    @db.Char(6)
  job_index               Int       @db.SmallInt
  handle_by               String?   @db.Char(7)
  start_date              DateTime? @db.Date
  finish_date             DateTime? @db.Date
  created_by              String?   @db.Char(7)
  created_timestamp       DateTime? @db.Timestamp(6)
  file_name               String?   @db.VarChar(200)
  default_incentive_point Float?
  adjust_incentive_point  Float?
  remark                  String?
  @@id([project_job_code, client_code, job_index])
  @@map("li_project_job_client_job")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (handle_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_job_code) REFERENCES li_project_job(code)`

## li_project_job_type

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiProjectJobType {
  code     String   @db.Char(3)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("li_project_job_type")
}
```

## li_project_outstanding

> 行数未知 · 8 列 · 主键 `project_code, line`

```prisma
model LiProjectOutstanding {
  project_code       String    @db.Char(9)
  line               Int       @db.SmallInt
  status             String?   @db.Char(1)
  desc1              String?
  in_charge          String?   @db.Char(7)
  target_finish_date DateTime? @db.Date
  created_by         String?   @db.Char(7)
  created_on         DateTime? @db.Timestamp(6)
  @@id([project_code, line])
  @@map("li_project_outstanding")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (in_charge) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_code) REFERENCES li_project(code)`

## li_project_outstanding_hist

> 行数未知 · 6 列 · 主键 `project_code, outstanding_line, line`

```prisma
model LiProjectOutstandingHist {
  project_code     String    @db.Char(9)
  outstanding_line Int       @db.SmallInt
  line             Int       @db.SmallInt
  created_by       String?   @db.Char(7)
  created_on       DateTime? @db.Timestamp(6)
  remark           String?
  @@id([project_code, outstanding_line, line])
  @@map("li_project_outstanding_hist")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_code) REFERENCES li_project(code)`

## li_project_schedule

> 行数未知 · 4 列 · 主键 `project_code, schedule_code`

```prisma
model LiProjectSchedule {
  project_code  String   @db.Char(9)
  schedule_code String   @db.Char(3)
  day_before    Int?     @db.SmallInt
  mark_delete   Boolean?
  @@id([project_code, schedule_code])
  @@map("li_project_schedule")
}
```

**外键**

- `FOREIGN KEY (project_code) REFERENCES li_project(code)`
- `FOREIGN KEY (schedule_code) REFERENCES li_project_task_hd(code)`

## li_project_standby

> 行数未知 · 4 列 · 主键 `project_code, standby_staff, from_datetime`

```prisma
model LiProjectStandby {
  project_code  String    @db.Char(9)
  standby_staff String    @db.Char(7)
  from_datetime DateTime  @db.Timestamp(6)
  to_datetime   DateTime? @db.Timestamp(6)
  @@id([project_code, standby_staff, from_datetime])
  @@map("li_project_standby")
}
```

**外键**

- `FOREIGN KEY (project_code) REFERENCES li_project(code)`
- `FOREIGN KEY (standby_staff) REFERENCES mn_staff(code)`

## li_project_task

> 行数未知 · 11 列 · 主键 `project_code, task_index`

```prisma
model LiProjectTask {
  project_code            String    @db.Char(9)
  task_index              Int       @db.SmallInt
  project_task_code       String?   @db.Char(3)
  handle_by               String?   @db.Char(7)
  complete_date           DateTime? @db.Date
  created_by              String?   @db.Char(7)
  created_timestamp       DateTime? @db.Timestamp(6)
  file_name               String?   @db.VarChar(200)
  default_incentive_point Float?
  adjust_incentive_point  Float?
  remark                  String?
  @@id([project_code, task_index])
  @@map("li_project_task")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (handle_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_code) REFERENCES li_project(code)`
- `FOREIGN KEY (project_task_code) REFERENCES li_project_task_hd(code)`

## li_project_task_hd

> 行数未知 · 15 列 · 主键 `code`

```prisma
model LiProjectTaskHd {
  code                    String   @db.Char(3)      @id
  desc1                   String?  @db.VarChar(200)
  desc2                   String?  @db.VarChar(200)
  day_before              Int?     @db.SmallInt
  remark1                 String?
  remark2                 String?
  sequence                Int?     @db.SmallInt
  compulsory              Boolean?
  use_in                  String?  @db.Char(1)      @default(dbgenerated("'B'::bpchar"))
  file_transfer_to_client Boolean?                  @default(false)
  file_read_level         Int?     @db.SmallInt     @default(0)
  force_upload_file       Boolean?                  @default(false)
  project_state           String?  @db.Char(1)
  incentive_method        String?  @db.Char(1)
  incentive_point         Float?
  @@map("li_project_task_hd")
}
```

## li_project_task_old

> 行数未知 · 10 列 · 无主键

```prisma
model LiProjectTaskOld {
  project_code      String    @db.Char(9)
  task_index        Int       @db.SmallInt
  project_task_code String?   @db.Char(3)
  handle_by         String?   @db.Char(7)
  upload_by         String?   @db.Char(7)
  upload_timestamp  DateTime? @db.Timestamp(6)
  file_name         String?   @db.VarChar(200)
  remark            String?
  ignore_task       Boolean?                   @default(false)
  complete_date     DateTime? @db.Date
  @@map("li_project_task_old")
}
```

## li_project_task_task

> 行数未知 · 6 列 · 主键 `project_code, project_task_code`

```prisma
model LiProjectTaskTask {
  project_code            String   @db.Char(9)
  project_task_code       String   @db.Char(3)
  default_incentive_point Float?
  adjust_incentive_point  Float?
  remark                  String?
  menu_input_count        String?  @db.Char(1)
  @@id([project_code, project_task_code])
  @@map("li_project_task_task")
}
```

**外键**

- `FOREIGN KEY (project_code) REFERENCES li_project(code)`
- `FOREIGN KEY (project_task_code) REFERENCES li_project_task_hd(code)`

## li_project_type

> 行数未知 · 6 列 · 主键 `code`

```prisma
model LiProjectType {
  code          String   @db.Char(3)      @id
  desc1         String?  @db.VarChar(200)
  desc2         String?  @db.VarChar(200)
  training_hour Int?     @db.SmallInt
  standby_hour  Int?     @db.SmallInt
  install_hour  Int?     @db.SmallInt
  @@map("li_project_type")
}
```

## li_quotation_group

> 行数未知 · 6 列 · 主键 `code`

```prisma
model LiQuotationGroup {
  code             String   @db.Char(8)  @id
  sequence         Int?     @db.SmallInt
  show_title       Boolean?              @default(true)
  group_count      Boolean?              @default(true)
  maintenance_item Boolean?              @default(false)
  type             String?  @db.Char(1)  @default(dbgenerated("'O'::bpchar"))
  @@map("li_quotation_group")
}
```

## li_quotation_group_item

> 行数未知 · 7 列 · 主键 `quotation_group_code, code`

```prisma
model LiQuotationGroupItem {
  quotation_group_code String   @db.Char(8)
  code                 String   @db.Char(8)
  sequence             Int?     @db.SmallInt
  group_count          Boolean?              @default(true)
  show_title           Boolean?              @default(true)
  payment_item         Boolean?              @default(false)
  type                 String?  @db.Char(2)  @default(dbgenerated("'NO'::bpchar"))
  @@id([quotation_group_code, code])
  @@map("li_quotation_group_item")
}
```

**外键**

- `FOREIGN KEY (quotation_group_code) REFERENCES li_quotation_group(code)`

## li_quotation_selection_group

> 行数未知 · 7 列 · 主键 `code`

```prisma
model LiQuotationSelectionGroup {
  code                      String   @db.Char(8)      @id
  desc1                     String?  @db.VarChar(200)
  desc2                     String?  @db.VarChar(200)
  quotation_group_item_code String?  @db.Char(8)
  type                      String?  @db.Char(1)      @default(dbgenerated("'N'::bpchar"))
  small_font                Boolean?                  @default(false)
  payment_percentage        Int?     @db.SmallInt     @default(0)
  @@map("li_quotation_selection_group")
}
```

## li_reason

> 行数未知 · 5 列 · 主键 `code`

```prisma
model LiReason {
  code           String   @db.Char(3)     @id
  desc1          String?  @db.VarChar(30)
  desc2          String?  @db.VarChar(30)
  reason_type    String?  @db.Char(2)     @default(dbgenerated("'WO'::bpchar"))
  require_remark Boolean?                 @default(false)
  @@map("li_reason")
}
```

## li_remote_log

> 行数未知 · 3 列 · 无主键

```prisma
model LiRemoteLog {
  datetime    DateTime? @db.Timestamp(6)
  staff       String?   @db.Char(7)
  client_code String?   @db.Char(6)
  @@map("li_remote_log")
}
```

## li_remote_method

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiRemoteMethod {
  code     String   @db.Char(3)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("li_remote_method")
}
```

## li_repair_record

> 行数未知 · 8 列 · 主键 `code`

```prisma
model LiRepairRecord {
  code               String    @db.Char(7) @id
  in_house_code      String?   @db.Char(7)
  repair_start_date  DateTime? @db.Date
  repair_finish_date DateTime? @db.Date
  suggest_trade_in   Boolean?
  trade_in_reason    String?   @db.Char(3)
  repair_by          String?   @db.Char(7)
  remarks            String?
  @@map("li_repair_record")
}
```

## li_repair_record_file

> 行数未知 · 7 列 · 主键 `code`

```prisma
model LiRepairRecordFile {
  in_house_record_code String?   @db.Char(7)
  code                 String    @db.Char(8)      @id
  file_desc            String?   @db.VarChar(200)
  file_name            String?   @db.VarChar(200)
  file                 Bytes?
  upload_by            String?   @db.Char(7)
  upload_datetime      DateTime? @db.Timestamp(6)
  @@map("li_repair_record_file")
}
```

## li_repair_record_part

> 行数未知 · 15 列 · 主键 `in_house_record_action_code, part_code`

```prisma
model LiRepairRecordPart {
  in_house_record_action_code String    @db.Char(8)
  part_code                   String    @db.VarChar(16)
  qty                         Int?
  new_part                    Boolean?
  second_hand                 Boolean?
  quotation                   Boolean?
  include_parts               Boolean?
  first_year                  Boolean?
  replace_staff               String?   @db.Char(7)
  ad_normal_damage            Boolean?                   @default(false)
  line                        Int?      @db.SmallInt
  free_qty                    Int?
  free_by                     String?   @db.Char(7)
  free_datetime               DateTime? @db.Timestamp(6)
  free_remark                 String?
  @@id([in_house_record_action_code, part_code])
  @@map("li_repair_record_part")
}
```

## li_repair_record_problem

> 行数未知 · 7 列 · 主键 `in_house_record_action_code, code`

```prisma
model LiRepairRecordProblem {
  in_house_record_action_code String   @db.Char(8)
  code                        String   @db.Char(8)
  problem_cause_code          String?  @db.Char(8)
  problem_set                 String?  @db.Char(8)
  problem_set_item            String?  @db.Char(8)
  remarks                     String?
  line                        Int?     @db.SmallInt
  @@id([in_house_record_action_code, code])
  @@map("li_repair_record_problem")
}
```

## li_report

> 行数未知 · 11 列 · 主键 `report_id`

```prisma
model LiReport {
  report_id     String   @db.Char(5)  @id
  system_id     String?  @db.Char(10)
  group_code    String?  @db.Char(2)
  level_group   String?  @db.Char(1)
  level         Int?     @db.SmallInt
  setting       String?
  type          String?  @db.Char(2)
  web_report    Boolean?
  date_range    Boolean?              @default(true)
  email_subject String?
  email_content String?
  @@map("li_report")
}
```

## li_rnd_job

> 行数未知 · 38 列 · 主键 `job_id`

```prisma
model LiRndJob {
  job_id                  Int       @db.SmallInt     @id
  rnd_job_number          String?   @db.VarChar(8)
  product_module          String?   @db.VarChar(3)
  program_sub_version     String?   @db.VarChar(10)
  job_title               String?   @db.VarChar(200)
  job_desc                String?
  client_code             String?   @db.Char(6)
  status                  String?   @db.Char(1)
  priority                Int?      @db.SmallInt
  job_remark              String?
  create_staff            String?   @db.Char(7)
  create_date             DateTime? @db.Timestamp(6)
  request_staff           String?   @db.Char(7)
  request_date            DateTime? @db.Timestamp(6)
  special_request         String?   @db.VarChar(255)
  approve_staff           String?   @db.Char(7)
  approve_date            DateTime? @db.Timestamp(6)
  confirm_staff           String?   @db.Char(7)
  confirm_date            DateTime? @db.Timestamp(6)
  pi_number               String?   @db.VarChar(100)
  audit_staff             String?   @db.Char(7)
  audit_date              DateTime? @db.Timestamp(6)
  free_approve_staff      String?   @db.Char(7)
  free_approve_date       DateTime? @db.Timestamp(6)
  charge_days             Float?
  charge_amt              Float?
  rnd_settings_remarks    String?
  pmd_estimate_days       Float?
  pmd_finish_staff        String?   @db.Char(7)
  pmd_finish_date         DateTime? @db.Date
  pmd_finish_update_staff String?   @db.Char(7)
  pmd_finish_update_date  DateTime? @db.Timestamp(6)
  pmd_url                 String?
  pmd_program_version     String?   @db.VarChar(100)
  pmd_remarks             String?
  last_modified_staff     String?   @db.Char(7)
  last_modified_datetime  DateTime? @db.Timestamp(6)
  developed_email_sent    String?
  @@map("li_rnd_job")
}
```

**外键**

- `FOREIGN KEY (approve_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (audit_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (confirm_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (free_approve_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (pmd_finish_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (pmd_finish_update_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (request_staff) REFERENCES mn_staff(code)`

## li_rnd_job_file

> 行数未知 · 8 列 · 主键 `job_id, file_index`

```prisma
model LiRndJobFile {
  job_id     Int       @db.SmallInt
  file_index Int       @db.SmallInt
  file_type  String?   @db.VarChar(3)
  file_desc  String?   @db.VarChar(200)
  file_date  DateTime? @db.Timestamp(6)
  file_by    String?   @db.Char(7)
  file_name  String?   @db.VarChar(200)
  file_size  BigInt?
  @@id([job_id, file_index])
  @@map("li_rnd_job_file")
}
```

**外键**

- `FOREIGN KEY (file_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (job_id) REFERENCES li_rnd_job(job_id)`

## li_rnd_job_module

> 行数未知 · 6 列 · 主键 `code`

```prisma
model LiRndJobModule {
  code               String   @db.VarChar(3)  @id
  short_name         String?  @db.VarChar(50)
  name               String?
  sequence           Int?     @db.SmallInt
  developed_email_to String?
  developed_email_cc String?
  @@map("li_rnd_job_module")
}
```

## li_rnd_job_version

> 行数未知 · 8 列 · 主键 `code`

```prisma
model LiRndJobVersion {
  code                String    @db.VarChar(13)  @id
  module              String?   @db.VarChar(3)
  sub_version         String?   @db.VarChar(10)
  release_date        DateTime? @db.Date
  released            Boolean?
  check_release_staff String?   @db.Char(7)
  check_release_date  DateTime? @db.Timestamp(6)
  remarks             String?
  @@map("li_rnd_job_version")
}
```

**外键**

- `FOREIGN KEY (check_release_staff) REFERENCES mn_staff(code)`

## li_rnd_job_work_staff

> 行数未知 · 9 列 · 主键 `job_id, index`

```prisma
model LiRndJobWorkStaff {
  job_id                Int       @db.SmallInt
  index                 Int       @db.SmallInt
  estimate_days         Float?
  estimate_update_staff String?   @db.Char(7)
  estimate_update_date  DateTime? @db.Timestamp(6)
  work_staff            String?   @db.Char(7)
  work_days             Float?
  work_update_date      DateTime? @db.Timestamp(6)
  finish_date           DateTime? @db.Timestamp(6)
  @@id([job_id, index])
  @@map("li_rnd_job_work_staff")
}
```

**外键**

- `FOREIGN KEY (estimate_update_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (job_id) REFERENCES li_rnd_job(job_id)`
- `FOREIGN KEY (work_staff) REFERENCES mn_staff(code)`

## li_sale_item

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiSaleItem {
  code     String   @db.Char(8)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("li_sale_item")
}
```

## li_sale_item_detail

> 行数未知 · 6 列 · 主键 `sale_item_code, equipment_type_code`

```prisma
model LiSaleItemDetail {
  sale_item_code      String   @db.Char(8)
  equipment_type_code String   @db.VarChar(16)
  desc1               String?  @db.VarChar(200)
  desc2               String?  @db.VarChar(200)
  countas             String?  @db.Char(2)
  compulsory          Boolean?
  @@id([sale_item_code, equipment_type_code])
  @@map("li_sale_item_detail")
}
```

**外键**

- `FOREIGN KEY (equipment_type_code) REFERENCES li_equipment_type(code)`

## li_sale_project

> 行数未知 · 41 列 · 主键 `code`

```prisma
model LiSaleProject {
  code                          String    @db.Char(8)      @id
  pi_number                     String?   @db.VarChar(60)
  job_number                    String?   @db.VarChar(60)
  contract_number               String?   @db.VarChar(60)
  client_code                   String?   @db.Char(6)
  salesman_code                 String?   @db.Char(7)
  stock_out_date                DateTime? @db.Date
  delivery_date                 DateTime? @db.Date
  use_date                      DateTime? @db.Date
  require_flower                Boolean?
  require_rnd                   Boolean?
  training_session              Int?      @db.SmallInt
  standby_session               Float?
  requested_by                  String?   @db.Char(7)
  requested_on                  DateTime? @db.Timestamp(6)
  salesman_approved_by          String?   @db.Char(7)
  salesman_approved_on          DateTime? @db.Timestamp(6)
  sales_manager_approved_by     String?   @db.Char(7)
  sales_manager_approved_on     DateTime? @db.Timestamp(6)
  project_approved_by           String?   @db.Char(7)
  project_approved_on           DateTime? @db.Timestamp(6)
  project_accepted_by           String?   @db.Char(7)
  project_accepted_on           DateTime? @db.Timestamp(6)
  remark                        String?
  project_type                  String?   @db.Char(3)
  account_approved_by           String?   @db.VarChar(7)
  account_approved_on           DateTime? @db.Timestamp(6)
  warranty_approved_by          String?   @db.VarChar(7)
  warranty_approved_on          DateTime? @db.Timestamp(6)
  warranty_type                 String?   @db.Char(2)
  normal_service_start          DateTime? @db.Time(6)
  normal_service_end            DateTime? @db.Time(6)
  holiday_service_start         DateTime? @db.Time(6)
  holiday_service_end           DateTime? @db.Time(6)
  free_hour_service             Int?      @db.SmallInt
  created_by                    String?   @db.VarChar(7)
  created_on                    DateTime? @db.Timestamp(6)
  business_partner_code         String?   @db.VarChar(10)
  stock_out_code                String?   @db.Char(8)
  contact_name_2nd_payment      String?   @db.VarChar(60)
  contact_tel_email_2nd_payment String?   @db.VarChar(200)
  @@map("li_sale_project")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (project_accepted_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_type) REFERENCES li_project_type(code)`
- `FOREIGN KEY (requested_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (sales_manager_approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (salesman_approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (salesman_code) REFERENCES mn_staff(code)`

## li_sale_project_file

> 行数未知 · 6 列 · 主键 `sale_project_code, code`

```prisma
model LiSaleProjectFile {
  sale_project_code String    @db.Char(8)
  code              String    @db.Char(8)
  file_desc         String?   @db.VarChar(200)
  file_name         String?   @db.VarChar(200)
  upload_by         String?   @db.Char(7)
  upload_datetime   DateTime? @db.Timestamp(6)
  @@id([sale_project_code, code])
  @@map("li_sale_project_file")
}
```

**外键**

- `FOREIGN KEY (upload_by) REFERENCES mn_staff(code)`

## li_sale_project_item

> 行数未知 · 16 列 · 主键 `sale_project_code, code`

```prisma
model LiSaleProjectItem {
  sale_project_code   String    @db.Char(8)
  sequence            Int       @db.SmallInt
  sale_item_code      String?   @db.Char(8)
  equipment_type_code String?   @db.VarChar(16)
  model_code          String?   @db.VarChar(16)
  qty                 Int?      @db.SmallInt
  provide_type        String?   @db.Char(1)
  remark              String?
  with_ma             Boolean?
  version             String?   @db.VarChar(10)
  mark_delete         Boolean?                   @default(false)
  edited_by           String?   @db.VarChar(7)
  edited_on           DateTime? @db.Timestamp(6)
  account_remark      String?
  warranty_type       String?   @db.Char(2)
  code                String    @db.Char(8)
  @@id([sale_project_code, code])
  @@map("li_sale_project_item")
}
```

**外键**

- `FOREIGN KEY (equipment_type_code) REFERENCES li_equipment_type(code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_sale_project_item_temp

> 行数未知 · 16 列 · 无主键

```prisma
model LiSaleProjectItemTemp {
  sale_project_code   String    @db.Char(8)
  sequence            Int       @db.SmallInt
  sale_item_code      String?   @db.Char(8)
  equipment_type_code String?   @db.VarChar(16)
  model_code          String?   @db.VarChar(16)
  qty                 Int?      @db.SmallInt
  provide_type        String?   @db.Char(1)
  remark              String?
  with_ma             Boolean?
  version             String?   @db.VarChar(10)
  mark_delete         Boolean?                   @default(false)
  edited_by           String?   @db.VarChar(7)
  edited_on           DateTime? @db.Timestamp(6)
  account_remark      String?
  warranty_type       String?   @db.Char(2)
  code                String    @db.Char(8)
  @@map("li_sale_project_item_temp")
}
```

## li_sale_project_submit_log

> 行数未知 · 7 列 · 主键 `sale_project_code, code`

```prisma
model LiSaleProjectSubmitLog {
  sale_project_code String    @db.Char(8)
  code              String    @db.Char(8)
  submited_by       String?   @db.Char(7)
  submited_on       DateTime? @db.Timestamp(6)
  rejected_by       String?   @db.Char(7)
  rejected_on       DateTime? @db.Timestamp(6)
  reason            String?
  @@id([sale_project_code, code])
  @@map("li_sale_project_submit_log")
}
```

**外键**

- `FOREIGN KEY (rejected_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (submited_by) REFERENCES mn_staff(code)`

## li_sale_project_temp

> 行数未知 · 39 列 · 无主键

```prisma
model LiSaleProjectTemp {
  code                      String    @db.Char(8)
  pi_number                 String?   @db.VarChar(60)
  job_number                String?   @db.VarChar(60)
  contract_number           String?   @db.VarChar(60)
  client_code               String?   @db.Char(6)
  salesman_code             String?   @db.Char(7)
  stock_out_date            DateTime? @db.Date
  delivery_date             DateTime? @db.Date
  use_date                  DateTime? @db.Date
  require_flower            Boolean?
  require_rnd               Boolean?
  training_session          Int?      @db.SmallInt
  standby_session           Float?
  requested_by              String?   @db.Char(7)
  requested_on              DateTime? @db.Timestamp(6)
  salesman_approved_by      String?   @db.Char(7)
  salesman_approved_on      DateTime? @db.Timestamp(6)
  sales_manager_approved_by String?   @db.Char(7)
  sales_manager_approved_on DateTime? @db.Timestamp(6)
  project_approved_by       String?   @db.Char(7)
  project_approved_on       DateTime? @db.Timestamp(6)
  project_accepted_by       String?   @db.Char(7)
  project_accepted_on       DateTime? @db.Timestamp(6)
  remark                    String?
  project_type              String?   @db.Char(3)
  account_approved_by       String?   @db.VarChar(7)
  account_approved_on       DateTime? @db.Timestamp(6)
  warranty_approved_by      String?   @db.VarChar(7)
  warranty_approved_on      DateTime? @db.Timestamp(6)
  warranty_type             String?   @db.Char(2)
  normal_service_start      DateTime? @db.Time(6)
  normal_service_end        DateTime? @db.Time(6)
  holiday_service_start     DateTime? @db.Time(6)
  holiday_service_end       DateTime? @db.Time(6)
  free_hour_service         Int?      @db.SmallInt
  created_by                String?   @db.VarChar(7)
  created_on                DateTime? @db.Timestamp(6)
  business_partner_code     String?   @db.VarChar(10)
  stock_out_code            String?   @db.Char(8)
  @@map("li_sale_project_temp")
}
```

## li_sales_lead

> 行数未知 · 35 列 · 主键 `code`

```prisma
model LiSalesLead {
  code              String    @db.Char(10)     @id
  sales_lead_type   String?   @db.Char(1)
  status            String?   @db.Char(1)
  source            String?   @db.Char(1)
  sales_team_code   String?   @db.Char(5)
  salesman          String?   @db.Char(7)
  seito_office_code String?   @db.Char(6)
  office_name1      String?   @db.VarChar(200)
  office_name2      String?   @db.VarChar(200)
  office_tel        String?   @db.VarChar(30)
  office_fax        String?   @db.VarChar(20)
  office_email      String?   @db.VarChar(60)
  office_address1   String?   @db.VarChar(60)
  office_address2   String?   @db.VarChar(60)
  office_address3   String?   @db.VarChar(60)
  office_region     String?   @db.Char(3)
  office_country    String?   @db.Char(3)
  bussiness_type    String?   @db.Char(2)
  shop_name1        String?   @db.VarChar(200)
  shop_name2        String?   @db.VarChar(200)
  shop_tel          String?   @db.VarChar(30)
  shop_fax          String?   @db.VarChar(20)
  shop_email        String?   @db.VarChar(60)
  shop_type         String?   @db.Char(1)
  shop_address1     String?   @db.VarChar(60)
  shop_address2     String?   @db.VarChar(60)
  shop_address3     String?   @db.VarChar(60)
  shop_region       String?   @db.Char(3)
  shop_country      String?   @db.Char(3)
  requirement       String?
  remarks           String?
  created_by        String?   @db.Char(7)
  created_on        DateTime? @db.Timestamp(6)
  last_modified_by  String?   @db.Char(7)
  last_modified_on  DateTime? @db.Timestamp(6)
  @@map("li_sales_lead")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (last_modified_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (office_country) REFERENCES mn_country(code)`
- `FOREIGN KEY (office_region) REFERENCES mn_region(code)`
- `FOREIGN KEY (sales_team_code) REFERENCES li_sales_team(code)`
- `FOREIGN KEY (salesman) REFERENCES mn_staff(code)`
- `FOREIGN KEY (shop_country) REFERENCES mn_country(code)`
- `FOREIGN KEY (shop_region) REFERENCES mn_region(code)`

## li_sales_lead_contact

> 行数未知 · 10 列 · 主键 `sales_lead_code, sequence`

```prisma
model LiSalesLeadContact {
  sales_lead_code String   @db.Char(10)
  sequence        Int      @db.SmallInt
  name            String?  @db.VarChar(60)
  tel             String?  @db.VarChar(20)
  mobile          String?  @db.VarChar(20)
  fax             String?  @db.VarChar(20)
  email           String?  @db.VarChar(60)
  position        String?  @db.VarChar(200)
  main_contact    Boolean?                  @default(false)
  office          Boolean?                  @default(false)
  @@id([sales_lead_code, sequence])
  @@map("li_sales_lead_contact")
}
```

**外键**

- `FOREIGN KEY (sales_lead_code) REFERENCES li_sales_lead(code)`

## li_sales_lead_file

> 行数未知 · 6 列 · 主键 `sales_lead_code, code`

```prisma
model LiSalesLeadFile {
  sales_lead_code String    @db.Char(10)
  code            String    @db.Char(8)
  file_desc       String?   @db.VarChar(200)
  file_name       String?   @db.VarChar(200)
  upload_by       String?   @db.Char(7)
  upload_datetime DateTime? @db.Timestamp(6)
  @@id([sales_lead_code, code])
  @@map("li_sales_lead_file")
}
```

**外键**

- `FOREIGN KEY (sales_lead_code) REFERENCES li_sales_lead(code)`
- `FOREIGN KEY (upload_by) REFERENCES mn_staff(code)`

## li_sales_lead_history

> 行数未知 · 5 列 · 主键 `sales_lead_code, code`

```prisma
model LiSalesLeadHistory {
  sales_lead_code String    @db.Char(10)
  code            String    @db.Char(8)
  created_by      String?   @db.Char(7)
  created_on      DateTime? @db.Timestamp(6)
  remarks         String?
  @@id([sales_lead_code, code])
  @@map("li_sales_lead_history")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (sales_lead_code) REFERENCES li_sales_lead(code)`

## li_sales_project_job

> 行数未知 · 31 列 · 主键 `code`

```prisma
model LiSalesProjectJob {
  code                      String    @db.Char(8)      @id
  client_code               String?   @db.Char(6)
  project_job_type          String?   @db.Char(3)
  project_job_desc          String?
  salesman_code             String?   @db.Char(7)
  contact                   String?   @db.VarChar(200)
  contact_tel               String?   @db.VarChar(50)
  contract_number           String?   @db.VarChar(60)
  hardware_provide_by       String?   @db.Char(1)
  cod_amount                Float?
  require_delivey_note      Boolean?
  standby                   Int?      @db.SmallInt
  non_warranty_client       Boolean?
  rnd_complete_date         DateTime? @db.Date
  rnd_job                   String?   @db.VarChar(20)
  stock_out_date            DateTime? @db.Date
  expected_complete_date    DateTime? @db.Date
  require_job_day           Float?
  require_express_date      DateTime? @db.Date
  requested_by              String?   @db.Char(7)
  requested_on              DateTime? @db.Timestamp(6)
  sales_manager_approved_by String?   @db.Char(7)
  sales_manager_approved_on DateTime? @db.Timestamp(6)
  project_approved_by       String?   @db.Char(7)
  project_approved_on       DateTime? @db.Timestamp(6)
  project_accepted_by       String?   @db.Char(7)
  project_accepted_on       DateTime? @db.Timestamp(6)
  created_by                String?   @db.Char(7)
  created_on                DateTime? @db.Timestamp(6)
  account_approved_by       String?   @db.Char(7)
  account_approved_on       DateTime? @db.Timestamp(6)
  @@map("li_sales_project_job")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_accepted_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (project_job_type) REFERENCES li_project_job_type(code)`
- `FOREIGN KEY (requested_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (sales_manager_approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (salesman_code) REFERENCES mn_staff(code)`

## li_sales_project_job_client

> 行数未知 · 6 列 · 主键 `sales_project_job_code, client_code`

```prisma
model LiSalesProjectJobClient {
  sales_project_job_code String   @db.Char(8)
  client_code            String   @db.Char(6)
  non_warranty_client    Boolean?                  @default(false)
  contact                String?  @db.VarChar(200)
  contact_tel            String?  @db.VarChar(50)
  remark                 String?
  @@id([sales_project_job_code, client_code])
  @@map("li_sales_project_job_client")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`

## li_sales_project_job_file

> 行数未知 · 6 列 · 主键 `sales_project_job_code, code`

```prisma
model LiSalesProjectJobFile {
  sales_project_job_code String    @db.Char(8)
  code                   String    @db.Char(8)
  file_desc              String?   @db.VarChar(200)
  file_name              String?   @db.VarChar(200)
  upload_by              String?   @db.Char(7)
  upload_datetime        DateTime? @db.Timestamp(6)
  @@id([sales_project_job_code, code])
  @@map("li_sales_project_job_file")
}
```

**外键**

- `FOREIGN KEY (upload_by) REFERENCES mn_staff(code)`

## li_sales_project_job_submit_log

> 行数未知 · 7 列 · 主键 `sales_project_job_code, code`

```prisma
model LiSalesProjectJobSubmitLog {
  sales_project_job_code String    @db.Char(8)
  code                   String    @db.Char(8)
  submited_by            String?   @db.Char(7)
  submited_on            DateTime? @db.Timestamp(6)
  rejected_by            String?   @db.Char(7)
  rejected_on            DateTime? @db.Timestamp(6)
  reason                 String?
  @@id([sales_project_job_code, code])
  @@map("li_sales_project_job_submit_log")
}
```

**外键**

- `FOREIGN KEY (rejected_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (submited_by) REFERENCES mn_staff(code)`

## li_sales_team

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiSalesTeam {
  code     String   @db.Char(5)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("li_sales_team")
}
```

## li_sales_team_member

> 行数未知 · 3 列 · 主键 `sales_team_code, staff_code`

```prisma
model LiSalesTeamMember {
  sales_team_code String   @db.Char(5)
  staff_code      String   @db.Char(7)
  member_type     String?  @db.Char(1)
  @@id([sales_team_code, staff_code])
  @@map("li_sales_team_member")
}
```

## li_scan_serial

> 行数未知 · 8 列 · 主键 `code, model_code, serial_num`

```prisma
model LiScanSerial {
  code           String    @db.Char(8)
  scan_type      String    @db.Char(2)
  scan_time      DateTime? @db.Timestamp(6)
  model_code     String    @db.VarChar(16)
  serial_num     String    @db.VarChar(100)
  scaned_staff   String?   @db.Char(7)
  imported_staff String?   @db.Char(7)
  item_key_code  String?   @db.Char(8)
  @@id([code, model_code, serial_num])
  @@map("li_scan_serial")
}
```

## li_seito_serial

> 行数未知 · 3 列 · 主键 `serial`

```prisma
model LiSeitoSerial {
  serial          String   @db.Char(8)      @id
  model_code      String?  @db.VarChar(16)
  hardware_serial String?  @db.VarChar(100)
  @@map("li_seito_serial")
}
```

## li_serv_equip_model_bal_hist

> 行数未知 · 14 列 · 主键 `code`

```prisma
model LiServEquipModelBalHist {
  code                    String    @db.Char(9)      @id
  create_date             DateTime? @db.Date
  create_datetime         DateTime? @db.Timestamp(6)
  create_staff            String?   @db.Char(7)
  model_code              String?   @db.VarChar(16)
  ref_table               String?   @db.VarChar(30)
  ref_table_key           String?   @db.VarChar(20)
  document_type           String?   @db.Char(2)
  action_type             String?   @db.Char(2)
  previous_balance        Int?
  previous_onloan_balance Int?
  qty                     Int?
  balance                 Int?
  onloan_balance          Int?
  @@map("li_serv_equip_model_bal_hist")
}
```

## li_service_equip_onloan

> 行数未知 · 16 列 · 主键 `code`

```prisma
model LiServiceEquipOnloan {
  code          String    @db.Char(8)      @id
  client_code   String?   @db.Char(6)
  item_key_code String?   @db.Char(8)
  equ_num       String?   @db.Char(8)
  model_num     String?   @db.VarChar(16)
  onloan_sr_num String?   @db.Char(8)
  remark        String?
  completed     Boolean?
  pick_by       String?   @db.Char(7)
  pick_on       DateTime? @db.Timestamp(6)
  return_by     String?   @db.Char(7)
  return_on     DateTime? @db.Timestamp(6)
  receive_by    String?   @db.Char(7)
  receive_on    DateTime? @db.Timestamp(6)
  created_by    String?   @db.Char(7)
  created_on    DateTime? @db.Timestamp(6)
  @@map("li_service_equip_onloan")
}
```

**外键**

- `FOREIGN KEY (created_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (item_key_code) REFERENCES li_item(key_code)`
- `FOREIGN KEY (pick_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (receive_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (return_by) REFERENCES mn_staff(code)`

## li_service_record

> 行数未知 · 37 列 · 主键 `sr_number`

```prisma
model LiServiceRecord {
  sr_number                  String    @db.Char(8)      @id
  job_number                 String?   @db.Char(10)
  client_code                String?   @db.Char(6)
  create_staff               String?   @db.Char(7)
  handle_staff               String?   @db.Char(7)
  arr_datetime               DateTime? @db.Timestamp(6)
  dept_datetime              DateTime? @db.Timestamp(6)
  pay_received               Boolean?
  part_total                 Float?
  create_datetime            DateTime? @db.Timestamp(6)
  job_create_staff           String?   @db.Char(7)
  job_create_datetime        DateTime? @db.Timestamp(6)
  approval                   String?   @db.Char(2)
  charge_hours               Int?      @db.SmallInt
  remark                     String?
  approval_by                String?   @db.Char(7)
  reset_charge_by            String?   @db.Char(7)
  reset_charge_datetime      DateTime? @db.Timestamp(6)
  approval_datetime          DateTime? @db.Timestamp(6)
  charge_amt                 Float?
  dn_num                     String?   @db.VarChar(50)
  dn_amt                     Float?
  free_hours                 Int?      @db.SmallInt
  charge_type                String?   @db.Char(2)      @default(dbgenerated("'HR'::bpchar"))
  auto_sign_out              Boolean?
  follow_up                  String?
  late_input_reason          String?
  travelling_incentive_point Float?
  input_incentive_point      Float?
  problem_incentive_point    Float?
  working_incentive_point    Float?
  delivery_incentive_point   Float?
  pm_incentive_point         Float?
  incentive_point            Float?
  incentive_verify_by        String?   @db.Char(7)
  incentive_verify_datetime  DateTime? @db.Timestamp(6)
  pi_number                  String?   @db.VarChar(50)
  @@map("li_service_record")
}
```

**外键**

- `FOREIGN KEY (incentive_verify_by) REFERENCES mn_staff(code)`

## li_service_record_attachment

> 行数未知 · 6 列 · 主键 `sr_number, code`

```prisma
model LiServiceRecordAttachment {
  sr_number       String    @db.Char(8)
  code            String    @db.Char(8)
  file_desc       String?   @db.VarChar(200)
  file_name       String?   @db.VarChar(200)
  upload_by       String?   @db.Char(7)
  upload_datetime DateTime? @db.Timestamp(6)
  @@id([sr_number, code])
  @@map("li_service_record_attachment")
}
```

## li_service_record_inhouse_col

> 行数未知 · 14 列 · 主键 `sr_number, code`

```prisma
model LiServiceRecordInhouseCol {
  sr_number           String   @db.Char(8)
  code                String   @db.Char(8)
  model_num           String?  @db.VarChar(16)
  serial_num          String?  @db.VarChar(100)
  position            String?
  inhouse_num         String?  @db.VarChar(8)
  remark              String?
  location            String?  @db.Char(8)
  line                Int?     @db.SmallInt
  location_additional String?  @db.VarChar(10)
  part_code           String?  @db.VarChar(16)
  sr_problem_code     String?  @db.Char(8)
  item_key_code       String?  @db.Char(8)
  collect_reason_code String?  @db.Char(3)
  @@id([sr_number, code])
  @@map("li_service_record_inhouse_col")
}
```

**外键**

- `FOREIGN KEY (collect_reason_code) REFERENCES li_reason(code)`

## li_service_record_inhouse_ret

> 行数未知 · 13 列 · 主键 `sr_number, code`

```prisma
model LiServiceRecordInhouseRet {
  sr_number           String   @db.Char(8)
  code                String   @db.Char(8)
  model_num           String?  @db.VarChar(16)
  serial_num          String?  @db.VarChar(100)
  position            String?
  inhouse_num         String?  @db.VarChar(8)
  remark              String?
  location            String?  @db.Char(8)
  line                Int?     @db.SmallInt
  location_additional String?  @db.VarChar(10)
  sr_problem_code     String?  @db.Char(8)
  item_key_code       String?  @db.Char(8)
  part_code           String?  @db.VarChar(16)
  @@id([sr_number, code])
  @@map("li_service_record_inhouse_ret")
}
```

## li_service_record_onloan_lend

> 行数未知 · 12 列 · 主键 `sr_number, code`

```prisma
model LiServiceRecordOnloanLend {
  sr_number           String   @db.Char(8)
  code                String   @db.Char(8)
  equ_num             String?  @db.Char(8)
  model_num           String?  @db.VarChar(16)
  serial_num          String?  @db.VarChar(100)
  part_code           String?  @db.VarChar(16)
  position            String?
  location            String?  @db.Char(8)
  line                Int?     @db.SmallInt
  location_additional String?  @db.VarChar(10)
  sr_problem_code     String?  @db.Char(8)
  item_key_code       String?  @db.Char(8)
  @@id([sr_number, code])
  @@map("li_service_record_onloan_lend")
}
```

## li_service_record_onloan_ret

> 行数未知 · 12 列 · 主键 `sr_number, code`

```prisma
model LiServiceRecordOnloanRet {
  sr_number           String   @db.Char(8)
  code                String   @db.Char(8)
  equ_num             String?  @db.Char(8)
  model_num           String?  @db.VarChar(16)
  serial_num          String?  @db.VarChar(100)
  part_code           String?  @db.VarChar(16)
  position            String?
  location            String?  @db.Char(8)
  line                Int?     @db.SmallInt
  location_additional String?  @db.VarChar(10)
  sr_problem_code     String?  @db.Char(8)
  item_key_code       String?  @db.Char(8)
  @@id([sr_number, code])
  @@map("li_service_record_onloan_ret")
}
```

**外键**

- `FOREIGN KEY (model_num) REFERENCES li_model(code)`

## li_service_record_part

> 行数未知 · 11 列 · 主键 `sr_number, code`

```prisma
model LiServiceRecordPart {
  sr_number     String   @db.Char(8)
  code          String   @db.Char(8)
  model_num     String?  @db.VarChar(16)
  serial_num    String?  @db.VarChar(100)
  part_code     String?  @db.VarChar(16)
  qty           Int?     @db.SmallInt
  price         Float?
  human_damage  Boolean?
  part_return   Boolean?
  line          Int?     @db.SmallInt
  item_key_code String?  @db.Char(8)
  @@id([sr_number, code])
  @@map("li_service_record_part")
}
```

**外键**

- `FOREIGN KEY (model_num) REFERENCES li_model(code)`
- `FOREIGN KEY (part_code) REFERENCES li_part(code)`

## li_service_record_problem

> 行数未知 · 20 列 · 主键 `sr_number, code`

```prisma
model LiServiceRecordProblem {
  sr_number               String   @db.Char(8)
  code                    String   @db.Char(8)
  model_num               String?  @db.VarChar(16)
  serial_num              String?  @db.VarChar(100)
  problem_item            String?  @db.Char(8)
  problem_cause           String?  @db.Char(8)
  position                String?  @db.Char(8)
  remark                  String?
  location                String?  @db.Char(8)
  problem_set             String?  @db.Char(8)
  line                    Int?     @db.SmallInt
  location_additional     String?  @db.VarChar(10)
  equipment_num           String?  @db.Char(6)
  item_key_code           String?  @db.Char(8)
  default_incentive_point Float?
  adjust_incentive_point  Float?
  count_incentive         Boolean?
  incentive_type          String?  @db.Char(2)      @default(dbgenerated("'PR'::bpchar"))
  delivery_part_code      String?  @db.VarChar(16)
  printer_box             Boolean?                  @default(false)
  @@id([sr_number, code])
  @@map("li_service_record_problem")
}
```

**外键**

- `FOREIGN KEY (model_num) REFERENCES li_model(code)`
- `FOREIGN KEY (problem_cause) REFERENCES li_problem_cause(code)`
- `FOREIGN KEY (problem_item) REFERENCES li_problem_set_item(problem_code)`
- `FOREIGN KEY (problem_set) REFERENCES li_problem_set(code)`

## li_service_record_se_part_col

> 行数未知 · 13 列 · 主键 `sr_number, code`

```prisma
model LiServiceRecordSePartCol {
  sr_number           String   @db.Char(8)
  code                String   @db.Char(8)
  line                Int?     @db.SmallInt
  sr_problem_code     String?  @db.Char(8)
  item_key_code       String?  @db.Char(8)
  equipment_num       String?  @db.Char(6)
  model_num           String?  @db.VarChar(16)
  serial_num          String?  @db.VarChar(100)
  part_code           String?  @db.VarChar(16)
  position            String?
  location            String?  @db.Char(8)
  location_additional String?  @db.VarChar(10)
  remark              String?
  @@id([sr_number, code])
  @@map("li_service_record_se_part_col")
}
```

## li_service_record_se_part_use

> 行数未知 · 13 列 · 主键 `sr_number, code`

```prisma
model LiServiceRecordSePartUse {
  sr_number           String   @db.Char(8)
  code                String   @db.Char(8)
  line                Int?     @db.SmallInt
  sr_problem_code     String?  @db.Char(8)
  item_key_code       String?  @db.Char(8)
  equipment_num       String?  @db.Char(6)
  model_num           String?  @db.VarChar(16)
  serial_num          String?  @db.VarChar(100)
  part_code           String?  @db.VarChar(16)
  position            String?
  location            String?  @db.Char(8)
  location_additional String?  @db.VarChar(10)
  remark              String?
  @@id([sr_number, code])
  @@map("li_service_record_se_part_use")
}
```

## li_service_record_serviceman

> 行数未知 · 8 列 · 主键 `sr_number`

```prisma
model LiServiceRecordServiceman {
  sr_number       String    @db.Char(8)      @id
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  assign_staff    String?   @db.Char(7)
  status          String?   @db.Char(2)
  use_staff       String?   @db.Char(7)
  void_staff      String?   @db.Char(7)
  void_datetime   DateTime? @db.Timestamp(6)
  @@map("li_service_record_serviceman")
}
```

**外键**

- `FOREIGN KEY (assign_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`

## li_serviceman_part_balance_hist

> 行数未知 · 16 列 · 主键 `code`

```prisma
model LiServicemanPartBalanceHist {
  code                    String    @db.Char(9)      @id
  create_date             DateTime? @db.Date
  create_datetime         DateTime? @db.Timestamp(6)
  create_staff            String?   @db.Char(7)
  serviceman_code         String?   @db.Char(7)
  part_code               String?   @db.VarChar(16)
  ref_table               String?   @db.VarChar(30)
  ref_table_key           String?   @db.VarChar(20)
  document_type           String?   @db.Char(2)
  action_type             String?   @db.Char(2)
  previous_balance        Int?
  previous_onloan_balance Int?
  qty                     Int?
  balance                 Int?
  onloan_balance          Int?
  item_key_code           String?   @db.Char(8)
  @@map("li_serviceman_part_balance_hist")
}
```

## li_sign_io

> 行数未知 · 10 列 · 主键 `code`

```prisma
model LiSignIo {
  code            String    @db.Char(8)      @id
  data_type       String?   @db.Char(2)
  io_date         DateTime? @db.Date
  create_datetime DateTime? @db.Timestamp(6)
  io_datetime     DateTime? @db.Timestamp(6)
  staff           String?   @db.Char(7)
  io_gate         String?   @db.VarChar(10)
  io_type         String?   @db.Char(1)
  remark          String?
  io_out_datetime DateTime? @db.Timestamp(6)
  @@index([io_date])
  @@map("li_sign_io")
}
```

## li_sign_io_backup

> 行数未知 · 10 列 · 主键 `code`

```prisma
model LiSignIoBackup {
  code            String    @db.Char(8)      @id
  data_type       String?   @db.Char(2)
  io_date         DateTime? @db.Date
  create_datetime DateTime? @db.Timestamp(6)
  io_datetime     DateTime? @db.Timestamp(6)
  staff           String?   @db.Char(7)
  io_gate         String?   @db.Char(5)
  io_type         String?   @db.Char(1)
  remark          String?
  io_out_datetime DateTime? @db.Timestamp(6)
  @@map("li_sign_io_backup")
}
```

## li_sms_io

> 行数未知 · 8 列 · 主键 `code`

```prisma
model LiSmsIo {
  code             String    @db.Char(8)      @id
  create_datetime  DateTime? @db.Timestamp(6)
  sms_datetime     DateTime? @db.Timestamp(6)
  staff            String?   @db.Char(7)
  client_code      String?   @db.Char(6)
  io_type          String?   @db.Char(1)
  remark           String?
  sms_out_datetime DateTime? @db.Timestamp(6)
  @@map("li_sms_io")
}
```

## li_sms_io_old

> 行数未知 · 8 列 · 主键 `code`

```prisma
model LiSmsIoOld {
  code             String    @db.Char(8)      @id
  create_datetime  DateTime? @db.Timestamp(6)
  sms_datetime     DateTime? @db.Timestamp(6)
  staff            String?   @db.Char(7)
  client_code      String?   @db.Char(6)
  io_type          String?   @db.Char(1)
  remark           String?
  sms_out_datetime DateTime? @db.Timestamp(6)
  @@map("li_sms_io_old")
}
```

## li_staff_repair_equip_type

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiStaffRepairEquipType {
  code                String   @db.Char(8)     @id
  staff               String?  @db.Char(7)
  equipment_type_code String?  @db.VarChar(16)
  @@map("li_staff_repair_equip_type")
}
```

**外键**

- `FOREIGN KEY (equipment_type_code) REFERENCES li_equipment_type(code)`
- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## li_stock_model_action

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiStockModelAction {
  code     String   @db.Char(2)     @id
  desc1    String?  @db.VarChar(40)
  desc2    String?  @db.VarChar(40)
  @@map("li_stock_model_action")
}
```

## li_stock_model_balance_hist

> 行数未知 · 16 列 · 主键 `code`

```prisma
model LiStockModelBalanceHist {
  code                    String    @db.Char(9)      @id
  create_date             DateTime? @db.Date
  create_datetime         DateTime? @db.Timestamp(6)
  create_staff            String?   @db.Char(7)
  model_code              String?   @db.VarChar(16)
  ref_table               String?   @db.VarChar(30)
  ref_table_key           String?   @db.VarChar(20)
  document_type           String?   @db.Char(2)
  action_type             String?   @db.Char(2)
  previous_balance        Int?
  previous_onloan_balance Int?
  qty                     Int?
  balance                 Int?
  onloan_balance          Int?
  previous_ih_balance     Int?                       @default(0)
  ih_balance              Int?                       @default(0)
  @@map("li_stock_model_balance_hist")
}
```

## li_stock_model_onloan_hist

> 行数未知 · 8 列 · 主键 `code`

```prisma
model LiStockModelOnloanHist {
  code               Int                       @id
  model_code         String?  @db.VarChar(16)
  serial_num         String?  @db.VarChar(100)
  qty                Int?     @db.SmallInt
  stock_out_code     String?  @db.Char(8)
  stock_return_code  String?  @db.Char(8)
  stock_return_table String?  @db.VarChar(30)
  item_key_code      String?  @db.Char(8)
  @@map("li_stock_model_onloan_hist")
}
```

## li_stock_out

> 行数未知 · 19 列 · 主键 `key_code`

```prisma
model LiStockOut {
  key_code                  String    @db.Char(8)      @id
  desc1                     String?   @db.VarChar(255)
  create_staff              String?   @db.Char(7)
  create_date               DateTime? @db.Timestamp(6)
  receive_staff             String?   @db.Char(7)
  remarks                   String?
  stock_out_type            String?   @db.Char(2)
  verify_by                 String?   @db.Char(7)
  verify_on                 DateTime? @db.Timestamp(6)
  signature_on              DateTime? @db.Timestamp(6)
  reference_num             String?   @db.VarChar(30)
  client_code               String?   @db.Char(6)
  expect_return_date        DateTime? @db.Date
  approved_by               String?   @db.Char(7)
  invoice_num               String?   @db.VarChar(30)
  on_loan_service_equipment Boolean?
  print_tradein_dn          String?   @db.Char(8)
  requested_by              String?   @db.Char(7)
  previous_onloan_key_code  String?   @db.Char(8)
  @@map("li_stock_out")
}
```

**外键**

- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (receive_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (verify_by) REFERENCES mn_staff(code)`

## li_stock_out_file

> 行数未知 · 6 列 · 主键 `stock_out_code, code`

```prisma
model LiStockOutFile {
  stock_out_code  String    @db.Char(8)
  code            String    @db.Char(8)
  file_desc       String?   @db.VarChar(200)
  file_name       String?   @db.VarChar(200)
  upload_by       String?   @db.Char(7)
  upload_datetime DateTime? @db.Timestamp(6)
  @@id([stock_out_code, code])
  @@map("li_stock_out_file")
}
```

## li_stock_out_item

> 行数未知 · 11 列 · 主键 `key_code, line`

```prisma
model LiStockOutItem {
  key_code         String   @db.Char(8)
  line             Int      @db.SmallInt
  serial_num       String?  @db.VarChar(100)
  model_code       String?  @db.VarChar(16)
  qty              Int?     @db.SmallInt
  fixed_asset_num  String?  @db.VarChar(20)
  location         String?  @db.VarChar(30)
  equipment_num    String?  @db.Char(6)
  item_key_code    String?  @db.Char(8)
  inhouse_code     String?  @db.Char(7)
  new_inhouse_code String?  @db.Char(7)
  @@id([key_code, line])
  @@map("li_stock_out_item")
}
```

**外键**

- `FOREIGN KEY (key_code) REFERENCES li_stock_out(key_code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_stock_out_reserve

> 行数未知 · 3 列 · 主键 `key_code, model_code`

```prisma
model LiStockOutReserve {
  key_code   String   @db.Char(8)
  model_code String   @db.VarChar(16)
  qty        Int?
  @@id([key_code, model_code])
  @@map("li_stock_out_reserve")
}
```

**外键**

- `FOREIGN KEY (key_code) REFERENCES li_stock_out(key_code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_stock_out_tradein

> 行数未知 · 4 列 · 主键 `stock_out_code, line`

```prisma
model LiStockOutTradein {
  stock_out_code String   @db.Char(8)
  line           Int
  description    String?
  qty            Int                  @default(0)
  @@id([stock_out_code, line])
  @@map("li_stock_out_tradein")
}
```

## li_stock_part_action

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiStockPartAction {
  code     String   @db.Char(2)     @id
  desc1    String?  @db.VarChar(40)
  desc2    String?  @db.VarChar(40)
  @@map("li_stock_part_action")
}
```

## li_stock_part_balance_hist

> 行数未知 · 12 列 · 主键 `code`

```prisma
model LiStockPartBalanceHist {
  code             String    @db.Char(9)      @id
  create_date      DateTime? @db.Date
  create_datetime  DateTime? @db.Timestamp(6)
  create_staff     String?   @db.Char(7)
  part_code        String?   @db.VarChar(16)
  ref_table        String?   @db.VarChar(30)
  ref_table_key    String?   @db.VarChar(20)
  document_type    String?   @db.Char(2)
  action_type      String?   @db.Char(2)
  previous_balance Int?
  qty              Int?
  balance          Int?
  @@map("li_stock_part_balance_hist")
}
```

## li_stock_return

> 行数未知 · 13 列 · 主键 `key_code`

```prisma
model LiStockReturn {
  key_code                 String    @db.Char(8)      @id
  desc1                    String?   @db.VarChar(255)
  create_staff             String?   @db.Char(7)
  create_date              DateTime? @db.Timestamp(6)
  return_staff             String?   @db.Char(7)
  remarks                  String?
  stock_return_type        String?   @db.Char(2)
  approved_by              String?   @db.Char(7)
  approved_on              DateTime? @db.Timestamp(6)
  signature_on             DateTime? @db.Timestamp(6)
  reference_num            String?   @db.VarChar(30)
  client_code              String?   @db.Char(6)
  onloan_service_equipment Boolean?
  @@map("li_stock_return")
}
```

**外键**

- `FOREIGN KEY (approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (client_code) REFERENCES li_client(code)`
- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (return_staff) REFERENCES mn_staff(code)`

## li_stock_return_item

> 行数未知 · 7 列 · 主键 `key_code, line`

```prisma
model LiStockReturnItem {
  key_code      String   @db.Char(8)
  line          Int      @db.SmallInt
  serial_num    String?  @db.VarChar(100)
  model_code    String?  @db.VarChar(16)
  qty           Int?     @db.SmallInt
  is_delivered  Boolean?
  item_key_code String?  @db.Char(8)
  @@id([key_code, line])
  @@map("li_stock_return_item")
}
```

**外键**

- `FOREIGN KEY (key_code) REFERENCES li_stock_return(key_code)`
- `FOREIGN KEY (model_code) REFERENCES li_model(code)`

## li_supplier

> 行数未知 · 13 列 · 主键 `code`

```prisma
model LiSupplier {
  code         String   @db.VarChar(10)  @id
  desc1        String?  @db.VarChar(200)
  desc2        String?  @db.VarChar(200)
  addr1        String?  @db.VarChar(60)
  addr2        String?  @db.VarChar(60)
  addr3        String?  @db.VarChar(60)
  tel          String?  @db.VarChar(50)
  salesman1    String?  @db.VarChar(200)
  salesman2    String?  @db.VarChar(200)
  salesman1tel String?  @db.VarChar(50)
  salesman2tel String?  @db.VarChar(50)
  remarks      String?
  country_code String?  @db.Char(3)
  @@map("li_supplier")
}
```

**外键**

- `FOREIGN KEY (country_code) REFERENCES mn_country(code)`

## li_supplier_dn

> 行数未知 · 9 列 · 主键 `code`

```prisma
model LiSupplierDn {
  code          String    @db.Char(8)      @id
  supplier_code String?   @db.VarChar(10)
  dn_num        String?   @db.VarChar(20)
  delivery_date DateTime? @db.Date
  file_name     String?   @db.Char(200)
  po_num        String?   @db.VarChar(20)
  reference_num String?   @db.VarChar(30)
  created_by    String?   @db.Char(7)
  created_on    DateTime? @db.Timestamp(6)
  @@map("li_supplier_dn")
}
```

**外键**

- `FOREIGN KEY (supplier_code) REFERENCES li_supplier(code)`

## li_supplier_dn_item

> 行数未知 · 5 列 · 主键 `supplier_dn_code, model_code, serial_num`

```prisma
model LiSupplierDnItem {
  supplier_dn_code String    @db.Char(8)
  model_code       String    @db.VarChar(16)
  serial_num       String    @db.VarChar(100)
  warranty_expiry  DateTime? @db.Date
  item_key_code    String?   @db.Char(8)
  @@id([supplier_dn_code, model_code, serial_num])
  @@map("li_supplier_dn_item")
}
```

**外键**

- `FOREIGN KEY (model_code) REFERENCES li_model(code)`
- `FOREIGN KEY (supplier_dn_code) REFERENCES li_supplier_dn(code)`

## li_system_position

> 行数未知 · 3 列 · 主键 `code`

```prisma
model LiSystemPosition {
  code     String   @db.Char(8)     @id
  desc1    String?  @db.VarChar(30)
  desc2    String?  @db.VarChar(30)
  @@map("li_system_position")
}
```

## li_writeoff

> 行数未知 · 9 列 · 主键 `key_code, type`

```prisma
model LiWriteoff {
  key_code    String    @db.Char(8)
  type        String    @db.Char(1)
  staff       String?   @db.Char(7)
  datetime    DateTime? @db.Timestamp(6)
  action_date DateTime? @db.Date
  reason      String?   @db.VarChar(3)
  remark      String?
  approved_by String?   @db.Char(7)
  approved_on DateTime? @db.Timestamp(6)
  @@id([key_code, type])
  @@map("li_writeoff")
}
```

**外键**

- `FOREIGN KEY (approved_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (reason) REFERENCES li_reason(code)`
- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## li_writeoff_file

> 行数未知 · 6 列 · 主键 `writeoff_code, code`

```prisma
model LiWriteoffFile {
  writeoff_code   String    @db.Char(8)
  code            String    @db.Char(8)
  file_desc       String?   @db.VarChar(200)
  file_name       String?   @db.VarChar(200)
  upload_by       String?   @db.Char(7)
  upload_datetime DateTime? @db.Timestamp(6)
  @@id([writeoff_code, code])
  @@map("li_writeoff_file")
}
```

## li_writeoff_item

> 行数未知 · 6 列 · 主键 `key_code, type, model_code, serial_num`

```prisma
model LiWriteoffItem {
  key_code      String   @db.Char(8)
  type          String   @db.Char(1)
  model_code    String   @db.VarChar(16)
  serial_num    String   @db.VarChar(100)
  last_status   String?  @db.Char(2)
  item_key_code String?  @db.Char(8)
  @@id([key_code, type, model_code, serial_num])
  @@map("li_writeoff_item")
}
```

## mn_api_user

> 行数未知 · 4 列 · 主键 `staff`

```prisma
model MnApiUser {
  staff     String   @db.Char(7)     @id
  username  String?  @db.VarChar(60)
  password  String?
  suspended Boolean?
  @@map("mn_api_user")
}
```

**外键**

- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_approval_staff

> 行数未知 · 7 列 · 主键 `approval_type, approval_staff, line`

```prisma
model MnApprovalStaff {
  approval_type         String    @db.Char(3)
  approval_staff        String    @db.Char(7)
  line                  Int       @db.SmallInt
  department_code       String?   @db.Char(3)
  staff_code            String?   @db.Char(7)
  last_updated_datetime DateTime? @db.Timestamp(6)
  last_updated_by       String?   @db.Char(7)
  @@id([approval_type, approval_staff, line])
  @@map("mn_approval_staff")
}
```

## mn_approval_type

> 行数未知 · 3 列 · 主键 `code`

```prisma
model MnApprovalType {
  code     String   @db.Char(3)      @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("mn_approval_type")
}
```

## mn_bus

> 行数未知 · 11 列 · 主键 `bus_company, bus_no`

```prisma
model MnBus {
  bus_company String   @db.VarChar(10)
  bus_no      String   @db.VarChar(10)
  cyclic      Boolean?                  @default(false)
  from_desc1  String?  @db.VarChar(200)
  from_desc2  String?  @db.VarChar(200)
  to_desc1    String?  @db.VarChar(200)
  to_desc2    String?  @db.VarChar(200)
  non_ac_fare Float?
  ac_fare     Float?
  update      Boolean?                  @default(false)
  special     String?  @db.Char(1)
  @@id([bus_company, bus_no])
  @@map("mn_bus")
}
```

## mn_bus_route

> 行数未知 · 10 列 · 主键 `bus_company, bus_no, direction, bus_stop_no`

```prisma
model MnBusRoute {
  bus_company    String   @db.VarChar(10)
  bus_no         String   @db.VarChar(10)
  direction      Int      @db.SmallInt
  bus_stop_no    Int      @db.SmallInt
  bus_stop_name1 String?  @db.VarChar(200)
  bus_stop_name2 String?  @db.VarChar(200)
  address1       String?  @db.VarChar(200)
  address2       String?  @db.VarChar(200)
  non_ac_fare    Float?
  ac_fare        Float?
  @@id([bus_company, bus_no, direction, bus_stop_no])
  @@map("mn_bus_route")
}
```

## mn_bus_section_fare

> 行数未知 · 14 列 · 主键 `bus_company, bus_no, direction, bus_stop_no`

```prisma
model MnBusSectionFare {
  bus_company   String   @db.VarChar(10)
  bus_no        String   @db.VarChar(10)
  direction     Int      @db.SmallInt
  bus_stop_no   Int      @db.SmallInt
  from_desc1    String?  @db.VarChar(200)
  from_desc2    String?  @db.VarChar(200)
  to_desc1      String?  @db.VarChar(200)
  to_desc2      String?  @db.VarChar(200)
  from_address1 String?  @db.VarChar(200)
  from_address2 String?  @db.VarChar(200)
  to_address1   String?  @db.VarChar(200)
  to_address2   String?  @db.VarChar(200)
  non_ac_fare   Float?
  ac_fare       Float?
  @@id([bus_company, bus_no, direction, bus_stop_no])
  @@map("mn_bus_section_fare")
}
```

## mn_business_trip_record

> 行数未知 · 22 列 · 主键 `code`

```prisma
model MnBusinessTripRecord {
  code                String    @db.Char(8)      @id
  staff               String?   @db.Char(7)
  start_date          DateTime? @db.Date
  end_date            DateTime? @db.Date
  country             String?   @db.Char(3)
  remark              String?
  create_staff        String?   @db.Char(7)
  create_datetime     DateTime? @db.Timestamp(6)
  verify_staff        String?   @db.Char(7)
  verify_datetime     DateTime? @db.Timestamp(6)
  client_name         String?   @db.VarChar(200)
  trip_desc           String?
  hotel_name          String?   @db.VarChar(250)
  hotel_rate          Float?
  flight_number       String?   @db.VarChar(20)
  flight_fee          Float?
  allowance_given     Float?
  travel_insurance    Boolean?
  business_trip_type  String?   @db.Char(3)
  city                String?   @db.VarChar(200)
  insurance_policy_no String?   @db.VarChar(20)
  contacted_person    String?
  @@map("mn_business_trip_record")
}
```

**外键**

- `FOREIGN KEY (country) REFERENCES mn_country(code)`
- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_country

> 行数未知 · 3 列 · 主键 `code`

```prisma
model MnCountry {
  code     String   @db.Char(3)     @id
  desc1    String?  @db.VarChar(30)
  desc2    String?  @db.VarChar(30)
  @@map("mn_country")
}
```

## mn_department

> 行数未知 · 5 列 · 主键 `code`

```prisma
model MnDepartment {
  code             String   @db.Char(3)      @id
  desc1            String?  @db.VarChar(30)
  desc2            String?  @db.VarChar(30)
  department_head  String?  @db.Char(7)
  department_email String?  @db.VarChar(200)
  @@map("mn_department")
}
```

## mn_disciplined_record

> 行数未知 · 6 列 · 主键 `code`

```prisma
model MnDisciplinedRecord {
  code            String    @db.Char(8)      @id
  date            DateTime? @db.Date         @unique
  year            String?   @db.Char(4)
  month           String?   @db.Char(2)
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  @@map("mn_disciplined_record")
}
```

**外键**

- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`

## mn_disciplined_record_detail

> 行数未知 · 3 列 · 主键 `disciplined_code, staff`

```prisma
model MnDisciplinedRecordDetail {
  disciplined_code String   @db.Char(8)
  staff            String   @db.Char(7)
  disciplined      Boolean?
  @@id([disciplined_code, staff])
  @@map("mn_disciplined_record_detail")
}
```

**外键**

- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_door

> 行数未知 · 7 列 · 主键 `code`

```prisma
model MnDoor {
  code       String   @db.Char(3)      @id
  desc1      String?  @db.VarChar(200)
  desc2      String?  @db.VarChar(200)
  ip_address String?  @db.VarChar(200)
  port       Int?
  update_io  Boolean?                  @default(true)
  main_in    Boolean?                  @default(true)
  @@map("mn_door")
}
```

## mn_door_access

> 行数未知 · 5 列 · 主键 `door_code, staff_code`

```prisma
model MnDoorAccess {
  door_code     String   @db.Char(3)
  staff_code    String   @db.Char(7)
  access        Boolean?
  delete_record Boolean?
  sync          Boolean?
  @@id([door_code, staff_code])
  @@map("mn_door_access")
}
```

## mn_door_access_log

> 行数未知 · 8 列 · 主键 `code`

```prisma
model MnDoorAccessLog {
  code       String    @db.Char(36)     @id
  door_code  String?   @db.Char(3)
  staff_code String?   @db.Char(7)
  io_type    String?   @db.Char(1)
  io_time    DateTime? @db.Timestamp(6)
  card_no    String?   @db.VarChar(12)
  event      String?   @db.Char(7)
  user_id    String?   @db.VarChar(5)
  @@map("mn_door_access_log")
}
```

## mn_duty_record

> 行数未知 · 6 列 · 主键 `code`

```prisma
model MnDutyRecord {
  code            String    @db.Char(8)      @id
  date            DateTime? @db.Date         @unique
  type            String?   @db.Char(2)
  remark          String?
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  @@map("mn_duty_record")
}
```

**外键**

- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`

## mn_duty_record_detail

> 行数未知 · 4 列 · 主键 `duty_code, code`

```prisma
model MnDutyRecordDetail {
  duty_code String   @db.Char(8)
  code      String   @db.Char(8)
  staff     String?  @db.Char(7)
  sat_type  String?  @db.Char(2)
  @@id([duty_code, code])
  @@map("mn_duty_record_detail")
}
```

**外键**

- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_duty_request

> 行数未知 · 11 列 · 主键 `code`

```prisma
model MnDutyRequest {
  code            String    @db.Char(8)      @id
  staff           String?   @db.Char(7)
  duty_date       DateTime? @db.Date
  start_time      DateTime? @db.Time(6)
  end_time        DateTime? @db.Time(6)
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  verify_staff    String?   @db.Char(7)
  verify_datetime DateTime? @db.Timestamp(6)
  reason          String?
  remark          String?
  @@map("mn_duty_request")
}
```

**外键**

- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (verify_staff) REFERENCES mn_staff(code)`

## mn_file2

> 行数未知 · 6 列 · 主键 `parent_table_key, table_name, table_key`

```prisma
model MnFile2 {
  parent_table_key String    @db.VarChar(16)
  table_name       String    @db.VarChar(30)
  table_key        String    @db.VarChar(10)
  file             Bytes?
  mark_update      Boolean?
  last_update_time DateTime? @db.Timestamp(6)
  @@id([parent_table_key, table_name, table_key])
  @@map("mn_file2")
}
```

## mn_incentive_adjustment

> 行数未知 · 12 列 · 主键 `code, ref_num`

```prisma
model MnIncentiveAdjustment {
  code            String    @db.Char(8)
  adjustment_type String?   @db.Char(2)
  action_type     String?   @db.Char(1)
  adjust_date     DateTime? @db.Date
  staff           String?   @db.Char(7)
  point           Float?
  ref_num         String    @db.Char(8)
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  verify_staff    String?   @db.Char(7)
  verify_datetime DateTime? @db.Timestamp(6)
  detail          String?
  @@id([code, ref_num])
  @@map("mn_incentive_adjustment")
}
```

**外键**

- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (verify_staff) REFERENCES mn_staff(code)`

## mn_leave_bal_hist

> 行数未知 · 13 列 · 主键 `code`

```prisma
model MnLeaveBalHist {
  code            String    @db.Char(8)      @id
  leave_code      String?   @db.Char(8)
  staff           String?   @db.Char(7)
  type            String?   @db.Char(2)
  action_type     String?   @db.Char(2)
  last_bal        Float?
  qty             Float?
  new_bal         Float?
  count_al        Boolean?
  count_ot        Boolean?
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  fiscal_year     String?   @db.Char(4)
  @@map("mn_leave_bal_hist")
}
```

## mn_leave_record

> 行数未知 · 18 列 · 主键 `code`

```prisma
model MnLeaveRecord {
  code             String    @db.Char(8)      @id
  type             String?   @db.Char(2)
  action_type      String?   @db.Char(2)
  staff            String?   @db.Char(7)
  start_date       DateTime? @db.Date
  end_date         DateTime? @db.Date
  qty              Float?
  ad_hoc           Boolean?
  remark           String?
  create_staff     String?   @db.Char(7)
  create_datetime  DateTime? @db.Timestamp(6)
  mark_delete      Boolean?
  halfday_al_count Int?      @db.SmallInt
  halfday_ot_count Int?      @db.SmallInt
  verify_staff     String?   @db.Char(7)
  verify_datetime  DateTime? @db.Timestamp(6)
  reason           String?
  fiscal_year      String?   @db.Char(4)
  @@index([mark_delete])
  @@map("mn_leave_record")
}
```

**外键**

- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_leave_record_detail

> 行数未知 · 6 列 · 主键 `leave_code, code`

```prisma
model MnLeaveRecordDetail {
  leave_code String    @db.Char(8)
  code       String    @db.Char(8)
  date       DateTime? @db.Date
  day_type   String?   @db.Char(2)
  start_time DateTime? @db.Time(6)
  end_time   DateTime? @db.Time(6)
  @@id([leave_code, code])
  @@map("mn_leave_record_detail")
}
```

## mn_leave_record_type

> 行数未知 · 3 列 · 主键 `code`

```prisma
model MnLeaveRecordType {
  code     String   @db.Char(2)     @id
  desc1    String?  @db.VarChar(60)
  desc2    String?  @db.VarChar(60)
  @@map("mn_leave_record_type")
}
```

## mn_light_rail_fare

> 行数未知 · 4 列 · 主键 `from_light_rail_station_id, to_light_rail_station_id`

```prisma
model MnLightRailFare {
  from_light_rail_station_id Int      @db.SmallInt
  to_light_rail_station_id   Int      @db.SmallInt
  fare                       Float?
  update_fare                Boolean?              @default(false)
  @@id([from_light_rail_station_id, to_light_rail_station_id])
  @@map("mn_light_rail_fare")
}
```

## mn_light_rail_station

> 行数未知 · 3 列 · 主键 `id`

```prisma
model MnLightRailStation {
  id       Int      @db.SmallInt     @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("mn_light_rail_station")
}
```

## mn_locale

> 行数未知 · 7 列 · 主键 `fld_locale_code`

```prisma
model MnLocale {
  fld_locale_code  String   @db.Char(5)      @id
  fld_name         String?  @db.VarChar(200)
  fld_short_name   String?  @db.VarChar(10)
  fld_lang_index   String?  @db.Char(1)
  fld_ui_default   String?  @db.Char(1)
  fld_icon_path    String?  @db.VarChar(255)
  fld_data_default String?  @db.Char(1)
  @@map("mn_locale")
}
```

## mn_mtr_fare

> 行数未知 · 4 列 · 主键 `from_mtr_station_id, to_mtr_station_id`

```prisma
model MnMtrFare {
  from_mtr_station_id Int      @db.SmallInt
  to_mtr_station_id   Int      @db.SmallInt
  fare                Float?
  update_fare         Boolean?              @default(false)
  @@id([from_mtr_station_id, to_mtr_station_id])
  @@map("mn_mtr_fare")
}
```

## mn_mtr_line

> 行数未知 · 3 列 · 主键 `id`

```prisma
model MnMtrLine {
  id       Int      @db.SmallInt     @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("mn_mtr_line")
}
```

## mn_mtr_line_station

> 行数未知 · 2 列 · 主键 `mtr_line_id, mtr_station_id`

```prisma
model MnMtrLineStation {
  mtr_line_id    Int      @db.SmallInt
  mtr_station_id Int      @db.SmallInt
  @@id([mtr_line_id, mtr_station_id])
  @@map("mn_mtr_line_station")
}
```

## mn_mtr_station

> 行数未知 · 3 列 · 主键 `id`

```prisma
model MnMtrStation {
  id       Int      @db.SmallInt     @id
  desc1    String?  @db.VarChar(200)
  desc2    String?  @db.VarChar(200)
  @@map("mn_mtr_station")
}
```

## mn_notice

> 行数未知 · 10 列 · 主键 `code`

```prisma
model MnNotice {
  code       String   @db.Char(3)      @id
  desc1      String?  @db.VarChar(200)
  desc2      String?  @db.VarChar(200)
  subject    String?
  content    String?
  report_id  String?  @db.Char(5)
  send_type  String?  @db.Char(1)
  send_time  String?  @db.VarChar(30)
  lang_type  String?  @db.VarChar(20)
  expiry_day Int?     @db.SmallInt
  @@map("mn_notice")
}
```

## mn_notice_log

> 行数未知 · 11 列 · 主键 `code`

```prisma
model MnNoticeLog {
  code                 String    @db.Char(8)      @id
  email_datetime       DateTime? @db.Timestamp(6)
  notice_code          String?   @db.Char(3)
  to_address           String?
  subject              String?
  content              String?
  from_address         String?
  attachment           String?
  email_success        Boolean?
  email_log            String?
  last_update_datetime DateTime? @db.Timestamp(6)
  @@map("mn_notice_log")
}
```

## mn_notice_mail

> 行数未知 · 6 列 · 主键 `notice_code, email_type, email`

```prisma
model MnNoticeMail {
  notice_code  String   @db.Char(3)
  email_type   String   @db.Char(1)
  email        String   @db.VarChar(60)
  main_receive Boolean?                 @default(false)
  send_to      Boolean?                 @default(false)
  send_field   String?  @db.Char(1)     @default(dbgenerated("'T'::bpchar"))
  @@id([notice_code, email_type, email])
  @@map("mn_notice_mail")
}
```

## mn_office_calendar_log

> 行数未知 · 9 列 · 主键 `code`

```prisma
model MnOfficeCalendarLog {
  code                 String    @db.Char(8)      @id
  post_datetime        DateTime? @db.Timestamp(6)
  ics_key              String?   @db.VarChar(60)
  event_id             String?   @db.VarChar(300)
  action               String?   @db.Char(1)
  content              String?
  post_success         Boolean?
  post_log             String?
  last_update_datetime DateTime? @db.Timestamp(6)
  @@map("mn_office_calendar_log")
}
```

## mn_outdoor_record

> 行数未知 · 16 列 · 主键 `code`

```prisma
model MnOutdoorRecord {
  code            String    @db.Char(8)      @id
  type            String?   @db.Char(2)
  handle_staff    String?   @db.Char(7)
  arr_datetime    DateTime? @db.Timestamp(6)
  dept_datetime   DateTime? @db.Timestamp(6)
  job_site        String?   @db.VarChar(200)
  job_detail      String?
  remark          String?
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  job_user        String?   @db.VarChar(200)
  verify_staff    String?   @db.Char(7)
  verify_datetime DateTime? @db.Timestamp(6)
  ot_hour         Float?
  training_role   String?   @db.Char(2)
  incentive_point Float?
  @@map("mn_outdoor_record")
}
```

**外键**

- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (handle_staff) REFERENCES mn_staff(code)`

## mn_outlet

> 行数未知 · 16 列 · 主键 `code`

```prisma
model MnOutlet {
  code            String    @db.Char(5)      @id
  internal_code   String?   @db.VarChar(20)
  desc1           String?   @db.VarChar(30)
  desc2           String?   @db.VarChar(30)
  tel1            String?   @db.VarChar(20)
  tel2            String?   @db.VarChar(20)
  fax             String?   @db.VarChar(20)
  add_1           String?   @db.VarChar(60)
  add_2           String?   @db.VarChar(60)
  add_3           String?   @db.VarChar(60)
  region          String?   @db.Char(3)
  zip             String?   @db.Char(10)
  status          String?   @db.Char(1)
  status_datetime DateTime? @db.Timestamp(6)
  shop_manager    String?   @db.VarChar(30)
  remark          String?
  @@map("mn_outlet")
}
```

**外键**

- `FOREIGN KEY (code) REFERENCES mn_outlet_hd(code)`
- `FOREIGN KEY (region) REFERENCES mn_region(code)`

## mn_outlet_grp_det

> 行数未知 · 2 列 · 主键 `code, outlet`

```prisma
model MnOutletGrpDet {
  code     String   @db.Char(5)
  outlet   String   @db.Char(5)
  @@id([code, outlet])
  @@map("mn_outlet_grp_det")
}
```

**外键**

- `FOREIGN KEY (code) REFERENCES mn_outlet_hd(code)`
- `FOREIGN KEY (outlet) REFERENCES mn_outlet(code)`

## mn_outlet_hd

> 行数未知 · 4 列 · 主键 `code`

```prisma
model MnOutletHd {
  code     String   @db.Char(5)     @id
  type     String?  @db.Char(1)
  desc1    String?  @db.VarChar(30)
  desc2    String?  @db.VarChar(30)
  @@map("mn_outlet_hd")
}
```

## mn_position

> 行数未知 · 3 列 · 主键 `code`

```prisma
model MnPosition {
  code     String   @db.Char(3)     @id
  desc1    String?  @db.VarChar(30)
  desc2    String?  @db.VarChar(30)
  @@map("mn_position")
}
```

## mn_promote

> 行数未知 · 10 列 · 主键 `code, eff_date`

```prisma
model MnPromote {
  code           String    @db.Char(7)
  input_staff    String?   @db.Char(7)
  input_datetime DateTime? @db.Timestamp(6)
  eff_date       DateTime  @db.Date
  outlet         String?   @db.Char(5)
  dept           String?   @db.Char(3)
  post           String?   @db.Char(3)
  salary         Float?
  updated        Boolean?
  type           String?   @db.Char(1)
  @@id([code, eff_date])
  @@map("mn_promote")
}
```

**外键**

- `FOREIGN KEY (code) REFERENCES mn_staff(code)`
- `FOREIGN KEY (dept) REFERENCES mn_department(code)`
- `FOREIGN KEY (input_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (outlet) REFERENCES mn_outlet(code)`
- `FOREIGN KEY (post) REFERENCES mn_position(code)`

## mn_region

> 行数未知 · 4 列 · 主键 `code`

```prisma
model MnRegion {
  code         String   @db.Char(3)     @id
  desc1        String?  @db.VarChar(30)
  desc2        String?  @db.VarChar(30)
  country_code String?  @db.Char(3)
  @@map("mn_region")
}
```

**外键**

- `FOREIGN KEY (country_code) REFERENCES mn_country(code)`

## mn_report

> 行数未知 · 11 列 · 主键 `report_id`

```prisma
model MnReport {
  report_id     String   @db.Char(5)  @id
  system_id     String?  @db.Char(10)
  group_code    String?  @db.Char(2)
  level_group   String?  @db.Char(1)
  level         Int?     @db.SmallInt
  setting       String?
  type          String?  @db.Char(2)
  web_report    Boolean?
  date_range    Boolean?              @default(true)
  email_subject String?
  email_content String?
  @@map("mn_report")
}
```

## mn_right_grp_det

> 行数未知 · 4 列 · 主键 `g_code, r_code`

```prisma
model MnRightGrpDet {
  g_code   String   @db.VarChar(12)
  r_code   String   @db.VarChar(12)
  value    String?  @db.VarChar(36)
  d_value  String?
  @@id([g_code, r_code])
  @@map("mn_right_grp_det")
}
```

**外键**

- `FOREIGN KEY (g_code) REFERENCES mn_right_grp_hd(code)`

## mn_right_grp_hd

> 行数未知 · 3 列 · 主键 `code`

```prisma
model MnRightGrpHd {
  code     String   @db.VarChar(12) @id
  desc1    String?  @db.VarChar(30)
  desc2    String?  @db.VarChar(30)
  @@map("mn_right_grp_hd")
}
```

## mn_s_rights

> 行数未知 · 4 列 · 主键 `staff, outlet, r_group`

```prisma
model MnSRights {
  staff    String   @db.Char(7)
  outlet   String   @db.Char(5)
  r_group  String   @db.VarChar(36)
  d_group  String?
  @@id([staff, outlet, r_group])
  @@map("mn_s_rights")
}
```

**外键**

- `FOREIGN KEY (outlet) REFERENCES mn_outlet_hd(code)`
- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_shift_record

> 行数未知 · 16 列 · 主键 `code`

```prisma
model MnShiftRecord {
  code            String    @db.Char(8)      @id
  type            String?   @db.Char(2)
  staff           String?   @db.Char(7)
  date            DateTime? @db.Date
  day_type        String?   @db.Char(2)
  remark          String?
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  verify_staff    String?   @db.Char(7)
  verify_datetime DateTime? @db.Timestamp(6)
  document_code   String?
  client_code     String?   @db.Char(6)
  job_date        DateTime? @db.Date
  job_from_time   DateTime? @db.Time(6)
  job_to_time     DateTime? @db.Time(6)
  ad_hoc          Boolean?
  @@map("mn_shift_record")
}
```

**外键**

- `FOREIGN KEY (create_staff) REFERENCES mn_staff(code)`
- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_staff

> 行数未知 · 83 列 · 主键 `code`

```prisma
model MnStaff {
  code                         String    @db.Char(7)      @id
  password                     String?
  name1                        String?   @db.VarChar(60)
  name2                        String?   @db.VarChar(60)
  birth                        String?   @db.VarChar(10)
  sex                          String?   @db.Char(1)
  id                           String?
  tel1                         String?   @db.VarChar(20)
  tel2                         String?   @db.VarChar(20)
  add1_1                       String?   @db.VarChar(60)
  add1_2                       String?   @db.VarChar(60)
  add1_3                       String?   @db.VarChar(60)
  region1                      String?   @db.Char(3)
  zip1                         String?   @db.Char(10)
  add2_1                       String?   @db.VarChar(60)
  add2_2                       String?   @db.VarChar(60)
  add2_3                       String?   @db.VarChar(60)
  region2                      String?   @db.Char(3)
  zip2                         String?   @db.Char(10)
  country                      String?   @db.Char(3)
  contract                     String?   @db.VarChar(10)
  e_contact                    String?   @db.VarChar(20)
  e_tel                        String?   @db.VarChar(20)
  email                        String?   @db.VarChar(60)
  outlet                       String?   @db.Char(5)
  dept                         String?   @db.Char(3)
  post                         String?   @db.Char(3)
  salary_type                  String?   @db.VarChar(4)
  salary                       Float?
  hour_rate                    Float?
  in_date                      DateTime? @db.Date
  in_outlet                    String?   @db.Char(5)
  in_dept                      String?   @db.Char(3)
  in_post                      String?   @db.Char(3)
  in_salary                    Float?
  status                       String?   @db.Char(1)
  status_datetime              DateTime? @db.Timestamp(6)
  education                    String?
  bank_acc                     String?   @db.VarChar(20)
  mpf_number                   String?   @db.VarChar(20)
  year_leave                   Float?
  month_leave                  Float?
  tips_part                    Float?
  double_pay                   Float?
  bonus                        Float?
  allowance1                   Float?
  allowance2                   Float?
  allowance3                   Float?
  intro                        String?   @db.VarChar(20)
  remark1                      String?
  remark2                      String?
  remark3                      String?
  last_job1                    String?   @db.VarChar(20)
  last_job2                    String?   @db.VarChar(20)
  card_code                    String?   @db.VarChar(12)
  active_from_date             DateTime? @db.Date
  active_to_date               DateTime? @db.Date
  free_quota_def               Float?
  free_quota_type              String?   @db.Char(1)
  last_reset_date              DateTime? @db.Date
  job_title                    String?   @db.VarChar(100)
  marital_status               String?   @db.Char(2)
  probat_end_date              DateTime? @db.Date
  general_hour                 Boolean?
  sat_type                     String?   @db.Char(2)
  al_balance                   Float?
  ot_balance                   Float?
  travelling                   String?   @db.VarChar(60)
  birthday                     DateTime? @db.Date
  halfday_al_bal               Int?      @db.SmallInt
  sms_tel                      String?   @db.VarChar(20)
  halfday_ot_bal               Int?      @db.SmallInt
  office_location              String?   @db.Char(2)
  home_to_office_time          Int?      @db.SmallInt
  home_to_office_fare          Float?
  office_to_home_time          Int?      @db.SmallInt
  office_to_home_fare          Float?
  duty_start_time              DateTime? @db.Time(6)
  check_lapse_hour             Boolean?                   @default(false)
  short_name                   String?   @db.VarChar(60)
  travel_insurance_expiry_date DateTime? @db.Date
  team                         String?   @db.Char(3)
  view_io                      Boolean?                   @default(true)
  @@map("mn_staff")
}
```

**外键**

- `FOREIGN KEY (country) REFERENCES mn_country(code)`
- `FOREIGN KEY (dept) REFERENCES mn_department(code)`
- `FOREIGN KEY (in_dept) REFERENCES mn_department(code)`
- `FOREIGN KEY (in_outlet) REFERENCES mn_outlet(code)`
- `FOREIGN KEY (in_post) REFERENCES mn_position(code)`
- `FOREIGN KEY (outlet) REFERENCES mn_outlet(code)`
- `FOREIGN KEY (post) REFERENCES mn_position(code)`
- `FOREIGN KEY (region1) REFERENCES mn_region(code)`
- `FOREIGN KEY (region2) REFERENCES mn_region(code)`

## mn_staff_config

> 行数未知 · 3 列 · 主键 `staff, key`

```prisma
model MnStaffConfig {
  staff    String   @db.Char(7)
  key      String   @db.VarChar(64)
  value    String?
  @@id([staff, key])
  @@map("mn_staff_config")
}
```

## mn_staff_file

> 行数未知 · 8 列 · 主键 `staff, file_index`

```prisma
model MnStaffFile {
  staff            String    @db.Char(7)
  file_index       Int       @db.SmallInt
  file_desc        String?   @db.VarChar(200)
  file_date        DateTime? @db.Date
  file_by          String?   @db.Char(7)
  file_level_group String?   @db.Char(1)
  file_level       Int?      @db.SmallInt
  file_name        String?   @db.VarChar(200)
  @@id([staff, file_index])
  @@map("mn_staff_file")
}
```

**外键**

- `FOREIGN KEY (file_by) REFERENCES mn_staff(code)`
- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_staff_fiscal_leave

> 行数未知 · 7 列 · 主键 `staff, fiscal_year`

```prisma
model MnStaffFiscalLeave {
  staff          String   @db.Char(7)
  fiscal_year    String   @db.Char(4)
  fiscal_leave   Float?
  al_balance     Float?
  halfday_al_bal Int?     @db.SmallInt
  halfday_ot_bal Int?     @db.SmallInt
  year_end       Boolean?              @default(false)
  @@id([staff, fiscal_year])
  @@map("mn_staff_fiscal_leave")
}
```

**外键**

- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_staff_free

> 行数未知 · 2 列 · 主键 `staff`

```prisma
model MnStaffFree {
  staff      String   @db.Char(7) @id
  quota_left Float?
  @@map("mn_staff_free")
}
```

**外键**

- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_staff_free_log

> 行数未知 · 8 列 · 无主键

```prisma
model MnStaffFreeLog {
  staff        String?   @db.Char(7)
  outlet       String?   @db.Char(5)
  datetime     DateTime? @db.Timestamp(6)
  type         String?   @db.Char(1)
  tran_index   Int?
  quota_before Float?
  quota_after  Float?
  remark       String?   @db.VarChar(20)
  @@map("mn_staff_free_log")
}
```

## mn_staff_title_hist

> 行数未知 · 8 列 · 主键 `code`

```prisma
model MnStaffTitleHist {
  code            String    @db.Char(8)      @id
  staff           String?   @db.Char(7)
  effect_date     DateTime? @db.Date
  dept            String?   @db.Char(3)
  job_title       String?   @db.VarChar(100)
  remark          String?
  create_staff    String?   @db.Char(7)
  create_datetime DateTime? @db.Timestamp(6)
  @@map("mn_staff_title_hist")
}
```

**外键**

- `FOREIGN KEY (dept) REFERENCES mn_department(code)`

## mn_system_config

> 行数未知 · 2 列 · 主键 `key`

```prisma
model MnSystemConfig {
  key      String   @db.VarChar(64) @id
  value    String?
  @@map("mn_system_config")
}
```

## mn_team

> 行数未知 · 4 列 · 主键 `code`

```prisma
model MnTeam {
  code     String   @db.Char(3)     @id
  desc1    String?  @db.VarChar(30)
  desc2    String?  @db.VarChar(30)
  dept     String?  @db.Char(3)
  @@map("mn_team")
}
```

**外键**

- `FOREIGN KEY (dept) REFERENCES mn_department(code)`

## mn_travelling

> 行数未知 · 6 列 · 主键 `code`

```prisma
model MnTravelling {
  code        String    @db.Char(8)      @id
  staff_code  String?   @db.Char(7)
  travel_date DateTime? @db.Date
  verify_by   String?   @db.Char(7)
  verify_on   DateTime? @db.Timestamp(6)
  remark      String?
  @@map("mn_travelling")
}
```

## mn_travelling_detail

> 行数未知 · 20 列 · 主键 `travelling_code, sequence`

```prisma
model MnTravellingDetail {
  travelling_code      String   @db.Char(8)
  sequence             Int      @db.SmallInt
  travelling_type      String?  @db.Char(3)
  travelling_num       String?  @db.VarChar(10)
  travelling_num_desc1 String?  @db.VarChar(250)
  travelling_num_desc2 String?  @db.VarChar(250)
  direction            Int?     @db.SmallInt
  direction_desc1      String?  @db.VarChar(250)
  direction_desc2      String?  @db.VarChar(250)
  from_code            String?  @db.VarChar(250)
  from_desc1           String?  @db.VarChar(250)
  from_desc2           String?  @db.VarChar(250)
  to_code              String?  @db.VarChar(250)
  to_desc1             String?  @db.VarChar(250)
  to_desc2             String?  @db.VarChar(250)
  fare                 Float?
  record_type          String?  @db.Char(2)
  record_key           String?  @db.VarChar(10)
  remark               String?
  from_to_location     String?  @db.Char(2)      @default(dbgenerated("'CC'::bpchar"))
  @@id([travelling_code, sequence])
  @@map("mn_travelling_detail")
}
```

## mn_working_hour

> 行数未知 · 6 列 · 主键 `code`

```prisma
model MnWorkingHour {
  code       String    @db.Char(8) @id
  staff      String?   @db.Char(7)
  start_date DateTime? @db.Date
  end_date   DateTime? @db.Date
  start_time DateTime? @db.Time(6)
  end_time   DateTime? @db.Time(6)
  @@map("mn_working_hour")
}
```

**外键**

- `FOREIGN KEY (staff) REFERENCES mn_staff(code)`

## mn_zimbra_calendar_log

> 行数未知 · 8 列 · 主键 `code`

```prisma
model MnZimbraCalendarLog {
  code                 String    @db.Char(8)      @id
  post_datetime        DateTime? @db.Timestamp(6)
  calendar_name        String?   @db.VarChar(60)
  ics_key              String?   @db.VarChar(60)
  content              String?
  post_success         Boolean?
  post_log             String?
  last_update_datetime DateTime? @db.Timestamp(6)
  @@map("mn_zimbra_calendar_log")
}
```

## module_setting

> 行数未知 · 6 列 · 主键 `module, outlet, station, setting`

```prisma
model ModuleSetting {
  module   String   @db.Char(2)
  version  String?  @db.Char(3)
  outlet   String   @db.Char(5)
  station  String   @db.Char(3)
  setting  String   @db.VarChar(64)
  value    String?
  @@id([module, outlet, station, setting])
  @@map("module_setting")
}
```

## oper_log

> 行数未知 · 11 列 · 无主键

```prisma
model OperLog {
  outlet     String?   @db.Char(5)
  staff      String?   @db.Char(7)
  datetime   DateTime? @db.Timestamp(6)
  sales_date DateTime? @db.Date
  log_type   String?   @db.Char(4)
  qty1       Int?
  qty2       Int?
  amount1    Float?
  amount2    Float?
  remark1    String?   @db.VarChar(20)
  remark2    String?   @db.VarChar(40)
  @@index([sales_date])
  @@map("oper_log")
}
```

## prog_setting

> 行数未知 · 5 列 · 主键 `outlet, station, setting`

```prisma
model ProgSetting {
  outlet   String   @db.Char(5)
  station  String   @db.Char(3)
  setting  String   @db.VarChar(64)
  value    String?
  type     String?  @db.Char(3)
  @@id([outlet, station, setting])
  @@map("prog_setting")
}
```

## resource_bundle

> 行数未知 · 7 列 · 主键 `id`

```prisma
model ResourceBundle {
  id            Int                       @id
  bundle        String?  @db.VarChar(255)
  country_code  String?  @db.Char(2)
  language_code String?  @db.Char(2)
  variant_code  String?  @db.VarChar(50)
  string_id     String?  @db.VarChar(200)
  string_value  String?  @db.VarChar(255)
  @@map("resource_bundle")
}
```

## stflaps_a1

> 行数未知 · 8 列 · 无主键

```prisma
model StflapsA1 {
  code            String?   @db.Char(7)
  name1           String?   @db.VarChar(60)
  name2           String?   @db.VarChar(60)
  office_location String?   @db.Char(2)
  dept            String?   @db.Char(3)
  io_date         DateTime? @db.Date
  weekday         Int?
  sat_type        String?   @db.Char(2)
  @@map("stflaps_a1")
}
```

## stflaps_b1

> 行数未知 · 36 列 · 无主键

```prisma
model StflapsB1 {
  staff_code         String?                  @db.Char(7)
  name1              String?                  @db.VarChar(60)
  name2              String?                  @db.VarChar(60)
  office_location    String?                  @db.Char(2)
  dept               String?                  @db.Char(3)
  department_desc1   String?                  @db.VarChar(30)
  department_desc2   String?                  @db.VarChar(30)
  io_date            DateTime?                @db.Date
  weekday            Int?
  sat_type           String?                  @db.Char(2)
  in_datetime        DateTime?                @db.Timestamp(6)
  out_datetime       DateTime?                @db.Timestamp(6)
  hour               Float?
  work_hour          Unsupported("interval")?
  lapse_hour         Unsupported("interval")?
  leave_day_type     String?                  @db.Char(null)
  leave_type         String?                  @db.Char(2)
  leave_type_desc    String?                  @db.Char(null)
  trip_country       String?                  @db.Char(3)
  trip_country_desc  String?                  @db.VarChar(30)
  trip_country_desc1 String?                  @db.VarChar(30)
  trip_country_desc2 String?                  @db.VarChar(30)
  trip_remark        String?
  shift_type         String?                  @db.Char(2)
  shift_type_desc    String?                  @db.Char(null)
  shift_day_type     String?                  @db.Char(2)
  shift_remark       String?
  duty_type          String?                  @db.Char(2)
  duty_type_desc     String?                  @db.Char(null)
  duty_sat_type      String?                  @db.Char(2)
  duty_remark        String?
  outdoor_type       String?                  @db.Char(2)
  outdoor_type_desc  String?                  @db.Char(null)
  outdoor_detail     String?
  holiday_desc1      String?                  @db.VarChar(30)
  holiday_desc2      String?                  @db.VarChar(30)
  @@map("stflaps_b1")
}
```

## temp1

> 行数未知 · 5 列 · 无主键

```prisma
model Temp1 {
  client_code       String?   @db.Char(6)
  model_code        String?   @db.VarChar(16)
  version           String?   @db.VarChar(20)
  start_use_date    DateTime? @db.Date
  software_add_code String?   @db.Char(8)
  @@map("temp1")
}
```

## temp_close

> 行数未知 · 2 列 · 无主键

```prisma
model TempClose {
  key_value String?   @db.VarChar(60)
  datetime  DateTime? @db.Timestamp(6)
  @@map("temp_close")
}
```

## tmp_incentive

> 行数未知 · 19 列 · 无主键

```prisma
model TmpIncentive {
  staff                     String?  @db.Char(7)
  staff_name                String?  @db.VarChar(60)
  status                    String?  @db.Char(1)
  prpa                      String?
  inhouse_count             BigInt?
  inhouse_incentive         Float?
  preinstallation_count     BigInt?
  preinstallation_incentive Float?
  onsite_count              BigInt?
  onsite_incentive          Float?
  live_run_count            BigInt?
  live_run_incentive        Float?
  job_count                 BigInt?
  job_incentive             Float?
  subtotal                  Float?
  ot_hours                  Float?
  ot_deduct                 Float?
  adjust_incentive          Float?
  working_hour              Float?
  @@map("tmp_incentive")
}
```

## 视图

- china_client_view
- client_collected_item_view
- client_onloan_item_view
- incentive_score_view
- inhouse_quotation_tradein_view
- inhouse_repair_problem_part_view
- item_ih_sr_history_view
- lang_text_view
- leave_record_view
- li_accessories_serial_view
- li_equipment_view
- li_item_view
- li_job_order_view
- li_model_view
- outdoor_record_view
- outdoor_reocrd_view
- part_hist_detail_view
- shift_record_view
- sr_inhouse_onloan_view
- sr_report_item_view
- sr_report_item_with_part_view
- staff_leave_detail_view
- staff_outdoorio_view
- staff_signio_view
- staff_smsio_view
- staff_srio_view
- stock_hist_detail_view
- stock_onloan_return_view
- test_view
- travelling_view

## 序列

- esli_part_stock_out_code_seq
- hasp_list_max_user_seq
- hasp_list_sz_max_user_seq
- house_status
- li_accessory_stock_in_code_seq
- li_brand_code_seq
- li_client_auto_email_log_code_seq
- li_client_chain_code_seq
- li_client_dn_code_seq
- li_client_hw_warranty_hist_seq
- li_client_software_add_seq
- li_client_stock_transfer_code_seq
- li_client_stop_service_history_seq
- li_client_sw_warranty_hist_seq
- li_client_warranty_history_seq
- li_client_warranty_hour_history_seq
- li_client_warranty_hour_seq
- li_equi_type_code_seq
- li_equipment_num_seq_c
- li_equipment_num_seq_d
- li_equipment_num_seq_k
- li_equipment_num_seq_l
- li_equipment_num_seq_m
- li_equipment_num_seq_p
- li_equipment_num_seq_s
- li_equipment_num_seq_t
- li_equipment_num_seq_u
- li_equipment_transfer_code_seq
- li_in_house_quotation_item_seq
- li_in_house_record_action_code_seq
- li_in_house_record_code_seq
- li_in_house_record_file_code_seq
- li_in_house_wait_part_seq
- li_io_import_code_seq
- li_item_client_seito_serial_seq
- li_item_code_seq
- li_item_source_code_seq_cl
- li_item_source_code_seq_se
- li_item_status_history_code_seq
- li_job_list_id_seq_rd
- li_job_order_file_code_seq
- li_location_code_seq
- li_ma_code_seq
- li_ma_quotation_code_seq
- li_ma_quotation_open_item_seq
- li_ma_quotation_seito_contact_seq
- li_manual_io_code_seq
- li_model_ma_code_seq
- li_notice_log_code_seq
- li_onloan_transfer_code_seq
- li_part_stock_in_code_seq
- li_part_writeoff_code_seq
- li_problem_cause_code_seq
- li_problem_code_seq
- li_problem_group_code_seq
- li_problem_set_code_seq
- li_project_job_type_code_seq
- li_quotation_item_group_item_seq
- li_quotation_selection_group_seq
- li_repair_record_problem_code_seq
- li_rnd_job_id_seq
- li_sale_project_code_seq
- li_sale_project_file_code_seq
- li_sale_project_item_code_seq
- li_sale_project_submit_log_code_seq
- li_sales_project_job_code_seq
- li_sales_project_job_file_code_seq
- li_sales_project_job_submit_log_code_seq
- li_scan_serial_seq_si
- li_scan_serial_seq_so
- li_seito_serial_seq
- li_service_equip_onloan_code_seq
- li_service_equipment_model_balance_hist_seq
- li_service_record_attachment_code_seq
- li_service_record_code_seq
- li_service_record_inhouse_collect_code_seq
- li_service_record_inhouse_return_code_seq
- li_service_record_onloan_lend_code_seq
- li_service_record_onloan_return_code_seq
- li_service_record_part_code_seq
- li_service_record_problem_code_seq
- li_service_record_se_part_col_code_seq
- li_service_record_se_part_use_code_seq
- li_serviceman_part_balance_hist_seq
- li_serviceman_repair_equip_type_code_seq
- li_sign_io_code_seq
- li_sms_io_code_seq
- li_sms_io_old_code_seq
- li_stock_model_balance_hist_seq
- li_stock_model_onloan_hist_seq
- li_stock_out_code_seq
- li_stock_out_file_code_seq
- li_stock_part_balance_hist_seq
- li_stock_return_code_seq
- li_supplier_dn_code_seq
- li_sytem_position_code_seq
- li_writeoff_code_seq
- li_writeoff_file_code_seq
- mn_business_trip_record_code_seq
- mn_disciplined_record_code_seq
- mn_duty_record_code_seq
- mn_duty_record_detail_code_seq
- mn_duty_request_code_seq
- mn_incentive_adjustment_code_seq
- mn_leave_bal_hist_code_seq
- mn_leave_record_code_seq
- mn_leave_record_detail_code_seq
- mn_office_calendar_log_code_seq
- mn_outdoor_record_code_seq
- mn_shift_record_code_seq
- mn_staff_title_hist_code_seq
- mn_travelling_record_code_seq
- mn_working_hour_code_seq
- mn_zimbra_calendar_log_code_seq
- seli_part_stock_out_code_seq
- test
