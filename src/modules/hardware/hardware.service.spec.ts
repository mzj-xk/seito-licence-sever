import { describe, expect, it, vi } from 'vitest';
import {
  HardwareNotFoundException,
  ServiceRecordNotFoundException,
  ShopNotFoundException,
} from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { HardwareService } from './hardware.service.js';

const shopRow = {
  code: 'S00982',
  office_code: 'C001',
  name1: '稻香-尖沙咀店',
  name2: null,
  address1: '尖沙咀彌敦道63號',
  tel: '+852 2123 4567',
  region: 'HKG',
  country: 'HKG',
  stop_service: false,
  install_date: new Date('2026-01-10T00:00:00.000Z'),
  contact_date: null,
  broadband_name: 'PCCW',
  broadband_expiry: new Date('2027-01-01T00:00:00.000Z'),
  fix_ip: true,
  method1_name: 'VNC',
  port1: 5900,
  method2_name: null,
  port2: null,
  remote_contact: '陳生',
  remote_remark: null,
  current_ip: '10.0.0.5',
  remote_updated_at: new Date('2026-12-01T00:00:00.000Z'),
  client_name1: '稻香集團',
  shop_lat: 22.2989,
  shop_lng: 114.1723,
  shop_coord_system: 'GCJ02',
};

const hardwareRow = {
  client_code: 'S00982',
  item_key_code: 'TESTITEM01',
  delivery_date: new Date('2026-01-10T00:00:00.000Z'),
  start_use_date: new Date('2026-01-15T00:00:00.000Z'),
  location: '前台',
  location_additional: null,
  warranty_start: new Date('2026-01-01T00:00:00.000Z'),
  warranty_end: new Date('2027-12-31T00:00:00.000Z'),
  warranty_type: 'LP',
  current_warranty_start: null,
  current_warranty_end: null,
  current_warranty_type: 'NO',
  provided_by: 'SE',
  remark: null,
  serial_num: 'TESTSN001',
  model_code: 'E0001',
  item_status: 'IU',
  model_desc1: 'ASUS 21.5" Monitor',
  model_desc2: 'ASUS 21.5" 顯示器',
  brand_name: 'ASUS',
  type_code: '0000000021',
  type_desc1: 'Monitor',
  type_desc2: '顯示器',
  shop_name: '稻香-尖沙咀店',
  office_code: 'C001',
  client_name1: '稻香集團',
  item_type: 'SA',
  item_client_code: 'S00982',
};

const recordRow = {
  sr_number: 'SR300001',
  job_number: '2505-01017',
  handle_staff: '0021322',
  create_datetime: new Date('2026-12-10T03:20:00.000Z'),
  serial_num: 'TESTSN001',
  problem_item: 'PI000001',
  problem_set: 'PS000002',
  problem_cause: 'PC000011',
  remark: '已恢復正常',
  problem_item_name: '無法開機',
  problem_set_name: 'UPS Problem',
  problem_cause_name: 'Software Re-install',
};

function createService(responses: unknown[][], appDevices: unknown[] = []) {
  const queryRaw = vi.fn();
  for (const response of responses) queryRaw.mockResolvedValueOnce(response);
  const findAppDevices = vi.fn().mockResolvedValue(appDevices);

  return {
    service: new HardwareService({
      $queryRaw: queryRaw,
      appSrDevice: { findMany: findAppDevices },
    } as unknown as PrismaService),
    queryRaw,
    findAppDevices,
  };
}

describe('HardwareService', () => {
  it('门店详情映射远程资料与客户', async () => {
    const { service } = createService([[shopRow]]);

    const shop = await service.getShop('S00982');

    expect(shop).toMatchObject({
      shopCode: 'S00982',
      clientCode: 'C001',
      clientName: '稻香集團',
      name: '稻香-尖沙咀店',
      maActive: true,
      broadbandCompany: 'PCCW',
      currentIp: '10.0.0.5',
      method1: 'VNC',
      port1: 5900,
      lat: 22.2989,
      lng: 114.1723,
      coordSystem: 'GCJ02',
      client: { clientCode: 'C001', name: '稻香集團' },
    });
  });

  it('门店列表映射客户名与保养状态', async () => {
    const { service } = createService([
      [
        {
          code: 'S20479',
          office_code: 'C92002',
          name1: 'S20479',
          name2: null,
          address1: null,
          tel: null,
          region: 'HKG',
          country: 'HKG',
          stop_service: false,
          client_name: 'C92002',
        },
      ],
    ]);

    const result = await service.listShops();

    expect(result.shops[0]).toMatchObject({
      shopCode: 'S20479',
      clientCode: 'C92002',
      clientName: 'C92002',
      maActive: true,
    });
  });

  it('门店不存在返回 ShopNotFoundException', async () => {
    const { service } = createService([[]]);

    await expect(service.getShop('NOPE')).rejects.toBeInstanceOf(
      ShopNotFoundException,
    );
  });

  it('门店硬件映射型号、归属、状态与保养', async () => {
    const { service } = createService([
      [shopRow],
      [hardwareRow],
      [{ count: 1 }],
    ]);

    const result = await service.listShopHardware('S00982');

    expect(result.shop.shopCode).toBe('S00982');
    expect(result.total).toBe(1);
    expect(result.hardware[0]).toMatchObject({
      id: 'TESTITEM01',
      sn: 'TESTSN001',
      model: { code: 'E0001', nameZh: 'ASUS 21.5" 顯示器', brand: 'ASUS' },
      equipmentType: { code: '0000000021', nameZh: '顯示器' },
      equipmentStatus: 'SEITO_EQUIPMENT',
      status: 'IN_USE',
      warrantyScope: 'PARTS_AND_LABOUR',
      currentWarrantyScope: 'NONE',
    });
  });

  it('扫 SN 返回设备 + 最近维修记录', async () => {
    const { service } = createService([[hardwareRow], [recordRow]]);

    const result = await service.getBySn('TESTSN001');

    expect(result.shop.shopCode).toBe('S00982');
    expect(result.client.clientCode).toBe('C001');
    expect(result.records[0]).toEqual({
      srNo: 'SR300001',
      sn: 'TESTSN001',
      type: 'SR',
      repairedAt: '2026-12-09T19:20:00.000Z',
      jobId: '2505-01017',
      jobNo: '2505-01017',
      staffId: '0021322',
      problem: '無法開機',
      problemSet: 'UPS Problem',
      problemCause: 'Software Re-install',
      solution: null,
      remark: '已恢復正常',
    });
  });

  it('门店维修记录取第一台设备摘要与设备数', async () => {
    const { service } = createService([
      [shopRow],
      [
        {
          sr_number: 'SR240622 ',
          job_number: '2505-00691 ',
          handle_staff: '0022745',
          create_datetime: new Date('2025-05-13T17:36:56.572Z'),
          arr_datetime: new Date('2025-05-13T15:50:00.000Z'),
          dept_datetime: new Date('2025-05-13T16:00:00.000Z'),
          device_count: 2,
          problem_item: 'PR000001',
          problem_set: 'PS000003',
          problem_cause: 'PC000009',
          remark: '調整托架後正常',
          problem_item_name: 'Printing fuzzy',
          problem_set_name: 'Printer Problem',
          problem_cause_name: 'Others Support',
        },
      ],
    ]);

    const result = await service.listShopRecords('S00982', 'SR', 10);

    expect(result.records[0]).toEqual({
      srNo: 'SR240622',
      type: 'SR',
      repairedAt: '2025-05-13T09:36:56.572Z',
      arrivedAt: '2025-05-13T07:50:00.000Z',
      departedAt: '2025-05-13T08:00:00.000Z',
      jobNo: '2505-00691',
      staffId: '0022745',
      deviceCount: 2,
      problem: 'Printing fuzzy',
      problemSet: 'Printer Problem',
      problemCause: 'Others Support',
      remark: '調整托架後正常',
    });
  });

  it('维修单详情返回设备与 5 个只读字段', async () => {
    const { service } = createService([
      [
        {
          sr_number: 'SR240622 ',
          job_number: '2505-00691 ',
          client_code: 'S00982 ',
          handle_staff: '0022745',
          create_datetime: new Date('2025-05-13T17:36:56.572Z'),
          arr_datetime: null,
          dept_datetime: null,
          remark: null,
          client_name: '稻香-尖沙咀店',
          office_code: 'C001',
          office_name: '稻香集團',
        },
      ],
      [
        {
          serial_num: 'TESTSN001',
          model_num: null,
          problem_item: 'PR000001',
          problem_set: 'PS000003',
          problem_cause: 'PC000009',
          remark: '已恢復',
          problem_item_name: 'Printing fuzzy',
          problem_set_name: 'Printer Problem',
          problem_cause_name: 'Others Support',
          model_code: 'E0001',
          model_desc1: 'ASUS 21.5" Monitor',
          model_desc2: 'ASUS 21.5" 顯示器',
        },
      ],
    ]);

    const result = await service.getRecord('SR240622');

    expect(result).toMatchObject({
      srNo: 'SR240622',
      type: 'SR',
      shopCode: 'S00982',
      shopName: '稻香-尖沙咀店',
      clientCode: 'C001',
      clientName: '稻香集團',
    });
    expect(result.devices[0]).toEqual({
      sn: 'TESTSN001',
      modelCode: 'E0001',
      modelNameZh: 'ASUS 21.5" 顯示器',
      modelNameEn: 'ASUS 21.5" Monitor',
      problem: 'Printing fuzzy',
      problemSet: 'Printer Problem',
      problemCause: 'Others Support',
      solution: null,
      remark: '已恢復',
    });
  });

  it('App 提交的维修单详情优先读 li_app_sr_device（含 solution）', async () => {
    const { service } = createService(
      [
        [
          {
            sr_number: 'SR240622 ',
            job_number: '2505-00691 ',
            client_code: 'S00982 ',
            handle_staff: '0022745',
            create_datetime: new Date('2025-05-13T17:36:56.572Z'),
            arr_datetime: null,
            dept_datetime: null,
            remark: null,
            client_name: '稻香-尖沙咀店',
            office_code: 'C001',
            office_name: '稻香集團',
          },
        ],
        [],
      ],
      [
        {
          sn: 'APP-SN-001',
          modelNo: 'I1139',
          name: 'HP PC T5000',
          problem: '開機無顯示',
          problemSet: '電源問題',
          problemCause: '電容老化',
          solution: '更換電源板',
          remark: '加急',
        },
      ],
    );

    const result = await service.getRecord('SR240622');

    expect(result.devices).toEqual([
      {
        sn: 'APP-SN-001',
        modelCode: 'I1139',
        modelNameZh: 'HP PC T5000',
        modelNameEn: null,
        problem: '開機無顯示',
        problemSet: '電源問題',
        problemCause: '電容老化',
        solution: '更換電源板',
        remark: '加急',
      },
    ]);
  });

  it('维修单不存在返回 ServiceRecordNotFoundException', async () => {
    const { service } = createService([[]]);

    await expect(service.getRecord('NOPE')).rejects.toBeInstanceOf(
      ServiceRecordNotFoundException,
    );
  });

  it('includeParts=true 但型号为空时仍返回 parts: []', async () => {
    const { service } = createService([
      [{ ...hardwareRow, model_code: null }],
      [],
    ]);

    const result = await service.getBySn('TESTSN001', { includeParts: true });

    expect(result.parts).toEqual([]);
  });

  it('客户设备的 ownership 为 customer，带门店/客户', async () => {
    const { service } = createService([[hardwareRow], []]);

    const result = await service.getBySn('TESTSN001');

    expect(result.ownership).toBe('customer');
    expect(result.shop).toEqual({ shopCode: 'S00982', name: '稻香-尖沙咀店' });
    expect(result.client).toEqual({ clientCode: 'C001', name: '稻香集團' });
  });

  it('借机（SE）的门店/客户以 li_item.client_code 为准，不用历史安装记录', async () => {
    const loanRow = {
      ...hardwareRow,
      client_code: 'S00010',
      item_type: 'SE',
      item_client_code: 'S20002',
      item_status: 'OL',
    };
    const { service } = createService([
      [loanRow],
      [
        {
          code: 'S20002',
          name: '借机门店',
          office_code: 'C90005',
          office_name: '借机客户',
        },
      ],
      [],
    ]);

    const result = await service.getBySn('TESTSN001');

    expect(result.ownership).toBe('seito');
    expect(result.shop).toEqual({ shopCode: 'S20002', name: '借机门店' });
    expect(result.client).toEqual({ clientCode: 'C90005', name: '借机客户' });
  });

  it('客户登记找不到时回退公司库存（借机）：ownership=seito，shop/client 为 null', async () => {
    const stockRow = {
      ...hardwareRow,
      client_code: null,
      item_key_code: 'STOCKITEM1',
      serial_num: 'SEITO-SN-001',
      item_type: 'SE',
      item_client_code: null,
      shop_name: null,
      office_code: null,
      client_name1: null,
      item_status: 'OL',
    };
    const { service, queryRaw } = createService([[], [stockRow], []]);

    const result = await service.getBySn('SEITO-SN-001');

    expect(result.ownership).toBe('seito');
    expect(result.shop).toBeNull();
    expect(result.client).toBeNull();
    expect(result.records).toEqual([]);
    expect(String(queryRaw.mock.calls[1]?.[0]?.sql)).toContain('item_type');
  });

  it('SN 不存在返回 HardwareNotFoundException', async () => {
    const { service } = createService([[], []]);

    await expect(service.getBySn('NOPE')).rejects.toBeInstanceOf(
      HardwareNotFoundException,
    );
  });
});
