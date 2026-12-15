import { Controller, Get } from '@nestjs/common';
import type { StaffSummary } from './staff.service.js';
import { StaffService } from './staff.service.js';

@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list(): Promise<{ staff: StaffSummary[] }> {
    return this.staff.listActive();
  }
}
