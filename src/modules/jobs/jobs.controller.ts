import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { CreateJobDto } from './dto/create-job.dto.js';
import { ListHistoryJobsQueryDto } from './dto/list-history-jobs-query.dto.js';
import { ListJobsQueryDto } from './dto/list-jobs-query.dto.js';
import { TodayJobsQueryDto } from './dto/today-jobs-query.dto.js';
import { UpdateJobDto } from './dto/update-job.dto.js';
import { UpdateJobStatusDto } from './dto/update-job-status.dto.js';
import { UpdateStaffStatusDto } from './dto/update-staff-status.dto.js';
import type { JobDetail } from './job-detail.js';
import { JobsService } from './jobs.service.js';

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateJobDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobDetail> {
    return this.jobs.create(dto, req.traceId);
  }

  /** 管理端通用列表：默认 OPEN，可按类型 / 仅今日 / 关键词筛选并分页 */
  @Get()
  list(
    @Query() query: ListJobsQueryDto,
  ): Promise<{ jobs: JobDetail[]; total: number }> {
    return this.jobs.list(query);
  }

  @Get('today')
  today(@Query() query: TodayJobsQueryDto): Promise<{ jobs: JobDetail[] }> {
    return this.jobs.listToday(query.staffId);
  }

  /** 历史工单：默认已取消，`?status=COMPLETED` 可看已完成 */
  @Get('history')
  history(
    @Query() query: ListHistoryJobsQueryDto,
  ): Promise<{ jobs: JobDetail[] }> {
    return this.jobs.listHistory(query);
  }

  @Get(':jobId')
  detail(@Param('jobId') jobId: string): Promise<JobDetail> {
    return this.jobs.getDetail(jobId);
  }

  /** 编辑工单（所有可编辑字段），成功后推送 job.updated */
  @Patch(':jobId')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  update(
    @Param('jobId') jobId: string,
    @Body() dto: UpdateJobDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobDetail> {
    return this.jobs.update(jobId, dto, req.traceId);
  }

  /** 更新工单负责人的状态（出发 / 到场 / 取消） */
  @Patch(':jobId/staff-status')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  updateStaffStatus(
    @Param('jobId') jobId: string,
    @Body() dto: UpdateStaffStatusDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobDetail> {
    return this.jobs.updateStaffStatus(jobId, dto, req.traceId);
  }

  @Patch(':jobId/status')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  updateStatus(
    @Param('jobId') jobId: string,
    @Body() dto: UpdateJobStatusDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobDetail> {
    return this.jobs.updateStatus(jobId, dto.status, req.traceId);
  }
}
