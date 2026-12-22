import { describe, expect, it, vi } from 'vitest';
import { ClientNotFoundException } from '../../common/http/business.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ClientsService } from './clients.service.js';

const clientRow = {
  code: 'C92002',
  name1: 'C92002',
  name2: 'C92002',
  chain_code: 'TAO-HS',
  chain_name: '稻香集團',
  tel: '+852 2123 4500',
  email: 'group@example.com',
  region: 'HKG',
  country: 'HKG',
  stop_service: false,
  shop_count: 3,
  bill_name: 'C92002',
  ma_name: 'C92002',
  fax: null,
  address1: '香港',
  warranty_start_date: new Date('2026-01-01T00:00:00.000Z'),
  warranty_end_date: new Date('2027-12-31T00:00:00.000Z'),
  remark: null,
  install_date: new Date('2025-01-01T00:00:00.000Z'),
  contact_date: null,
};

function createService(responses: unknown[][]) {
  const queryRaw = vi.fn();
  for (const response of responses) queryRaw.mockResolvedValueOnce(response);

  return {
    service: new ClientsService({
      $queryRaw: queryRaw,
    } as unknown as PrismaService),
    queryRaw,
  };
}

describe('ClientsService', () => {
  it('客户列表映射门店数、连锁与保养状态', async () => {
    const { service } = createService([[clientRow]]);

    const result = await service.list();

    expect(result.clients[0]).toMatchObject({
      clientCode: 'C92002',
      name: 'C92002',
      chainCode: 'TAO-HS',
      chainName: '稻香集團',
      shopCount: 3,
      maActive: true,
      region: 'HK',
    });
  });

  it('客户详情返回账单/合约字段', async () => {
    const { service } = createService([[clientRow]]);

    const detail = await service.detail('C92002');

    expect(detail).toMatchObject({
      billName: 'C92002',
      maName: 'C92002',
      address1: '香港',
      address2: null,
      address3: null,
      warrantyStart: '2025-12-31T16:00:00.000Z',
    });
  });

  it('客户不存在返回 ClientNotFoundException', async () => {
    const { service } = createService([[]]);

    await expect(service.detail('NOPE')).rejects.toBeInstanceOf(
      ClientNotFoundException,
    );
  });

  it('客户名下门店列表', async () => {
    const { service } = createService([
      [
        {
          code: 'S20479',
          office_code: 'C92002',
          name1: 'S20479',
          name2: null,
          address1: null,
          tel: null,
          region: 'HK',
          country: 'HKG',
          stop_service: false,
          client_name: 'C92002',
        },
      ],
    ]);

    const result = await service.shops('C92002');

    expect(result.shops[0]).toMatchObject({
      shopCode: 'S20479',
      clientCode: 'C92002',
      clientName: 'C92002',
      maActive: true,
    });
  });
});
