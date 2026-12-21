import { Controller, Get, Query, Req } from '@nestjs/common';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { ListJobsQueryDto, TodayJobsQueryDto } from './dto/list-jobs-query.dto.js';
import { JobsService } from './jobs.service.js';
import type { JobListItem } from './jobs.service.js';

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  /** 工单列表（只读）：默认开放单，可按工号过滤 */
  @Get()
  list(
    @Query() query: ListJobsQueryDto,
    @Req() req: RequestWithTrace,
  ): Promise<{ jobs: JobListItem[] }> {
    return this.jobs.list(query, req.staffId);
  }

  /** 今日 Call：status=O + 当前工号（不按日期过滤） */
  @Get('today')
  today(
    @Query() query: TodayJobsQueryDto,
    @Req() req: RequestWithTrace,
  ): Promise<{ jobs: JobListItem[] }> {
    return this.jobs.today(query.staffId, req.staffId, query.limit);
  }
}
