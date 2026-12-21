import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { ListJobsQueryDto } from './dto/list-jobs-query.dto.js';
import { JobsService } from './jobs.service.js';
import type { JobListItem } from './jobs.service.js';

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  /** 工单列表（只读）：只返回当前登录工号的开放单 */
  @Get()
  list(
    @Query() query: ListJobsQueryDto,
    @Req() req: RequestWithTrace,
  ): Promise<{ jobs: JobListItem[]; total: number }> {
    return this.jobs.list(query, req.staffId);
  }

  /** 工单详情（只读）：按 job_number 查 */
  @Get(':jobNumber')
  detail(@Param('jobNumber') jobNumber: string): Promise<JobListItem> {
    return this.jobs.detail(jobNumber);
  }
}
