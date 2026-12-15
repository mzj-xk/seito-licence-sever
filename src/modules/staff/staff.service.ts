import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface StaffSummary {
  staffId: string;
  name: string;
  nameEn: string | null;
  position: string | null;
  initials: string | null;
}

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  async listActive(): Promise<{ staff: StaffSummary[] }> {
    const staff = await this.prisma.staff.findMany({
      where: { active: true },
      orderBy: { staffId: 'asc' },
      take: 200,
    });

    return {
      staff: staff.map((member) => ({
        staffId: member.staffId,
        name: member.name,
        nameEn: member.nameEn,
        position: member.position,
        initials: member.initials,
      })),
    };
  }
}
