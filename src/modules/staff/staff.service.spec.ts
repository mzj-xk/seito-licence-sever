import type { Staff } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StaffService } from './staff.service.js';

const staff: Staff = {
  staffId: 'S001',
  name: '陳大文',
  nameEn: 'Frankie Chan',
  position: '現場支援工程師',
  initials: 'FC',
  email: 'frankie.chan@seito.example',
  entraOid: null,
  active: true,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

describe('StaffService', () => {
  it('只返回在职员工并映射为摘要', async () => {
    const findMany = vi.fn().mockResolvedValue([staff]);
    const service = new StaffService({
      staff: { findMany },
    } as unknown as PrismaService);

    const result = await service.listActive();

    expect(result.staff).toEqual([
      {
        staffId: 'S001',
        name: '陳大文',
        nameEn: 'Frankie Chan',
        position: '現場支援工程師',
        initials: 'FC',
      },
    ]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { active: true }, take: 200 }),
    );
  });
});
