import { Controller, Get, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { StaffService } from './staff.service.js';
import type { StaffSummary } from './staff.service.js';

class ListStaffQueryDto {
  /** 匹配工号 / 中文名 / 英文名 / 简称 */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  readonly kw?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2000)
  readonly limit?: number;
}

/** 员工目录（只读）：建单 / 改派的下拉用 */
@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list(@Query() query: ListStaffQueryDto): Promise<{ staff: StaffSummary[] }> {
    return this.staff.list(query.kw, query.limit ?? 500);
  }
}
