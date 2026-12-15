import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { CreateJobDto } from './dto/create-job.dto.js';
import { TodayJobsQueryDto } from './dto/today-jobs-query.dto.js';
import type { JobDetail } from './job-detail.js';
import { JobsService } from './jobs.service.js';

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Post()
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
}
