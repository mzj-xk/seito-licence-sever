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
import { TodayJobsQueryDto } from './dto/today-jobs-query.dto.js';
import { UpdateJobStatusDto } from './dto/update-job-status.dto.js';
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

  @Get('today')
  today(@Query() query: TodayJobsQueryDto): Promise<{ jobs: JobDetail[] }> {
    return this.jobs.listToday(query.staffId);
  }

  @Get(':jobId')
  detail(@Param('jobId') jobId: string): Promise<JobDetail> {
    return this.jobs.getDetail(jobId);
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
