import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { assertAppOnly } from '../../common/http/app-only.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import {
  ChangeJobStatusDto,
  CreateJobDto,
  ReassignJobDto,
  UpdateJobDto,
  UpdateStaffStatusDto,
} from './dto/create-job.dto.js';
import {
  ListAllJobsQueryDto,
  ListJobsQueryDto,
} from './dto/list-jobs-query.dto.js';
import { SaveDraftDto } from './dto/sr-draft.dto.js';
import { JobsService } from './jobs.service.js';
import type { JobListItem, JobPage, JobDraft } from './jobs.service.js';

/**
 * 工单接口。
 *
 * ⚠️ `POST /jobs`、`PATCH /jobs/{jobNumber}`、`PATCH /jobs/{jobNumber}/assignee`、
 * `PATCH /jobs/{jobNumber}/status` 只给 **Web 调试端** 使用，App 端不允许调用。
 * 这些写接口也**不推送任何 WebSocket 事件**：工单变更由旧桌面系统的数据库改动驱动，
 * 后端后续直接从数据库层面感知。
 */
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

  /** 全部工单（**仅供 Web 调试端测试**）：不按工号过滤，支持状态与分页 */
  @Get('all')
  listAll(@Query() query: ListAllJobsQueryDto): Promise<JobPage> {
    return this.jobs.listAll(query);
  }

  /** 工单详情（只读）：按 job_number 查 */
  @Get(':jobNumber')
  detail(@Param('jobNumber') jobNumber: string): Promise<JobListItem> {
    return this.jobs.detail(jobNumber);
  }

  /** 新建工单（**Web 调试端专用**，App 不得调用；不发 WS 事件） */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateJobDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobListItem> {
    return this.jobs.create(dto, req.staffId);
  }

  /** 更新负责人进度（**仅 App**，Web 端不允许调用） */
  @Patch(':jobNumber/staff-status')
  updateStaffStatus(
    @Param('jobNumber') jobNumber: string,
    @Body() dto: UpdateStaffStatusDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobListItem> {
    assertAppOnly(req);
    return this.jobs.updateStaffStatus(jobNumber, dto, req.staffId);
  }

  /** 读取维修草稿（App 断点续修；无草稿时 draft=null） */
  @Get(':jobNumber/draft')
  async getDraft(
    @Param('jobNumber') jobNumber: string,
  ): Promise<{ draft: JobDraft | null }> {
    return { draft: await this.jobs.getDraft(jobNumber) };
  }

  /** 保存/覆盖维修草稿（整包覆盖；payload 结构由 App 定义，≤512KB） */
  @Put(':jobNumber/draft')
  saveDraft(
    @Param('jobNumber') jobNumber: string,
    @Body() dto: SaveDraftDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobDraft> {
    return this.jobs.saveDraft(jobNumber, dto.payload, req.staffId);
  }

  /** 删除维修草稿（取消維修；提交成功后由提交接口清理） */
  @Delete(':jobNumber/draft')
  deleteDraft(
    @Param('jobNumber') jobNumber: string,
  ): Promise<{ deleted: boolean }> {
    return this.jobs.deleteDraft(jobNumber);
  }

  /** 修改工单内容（**Web 调试端专用**，App 不得调用；不发 WS 事件） */
  @Patch(':jobNumber')
  update(
    @Param('jobNumber') jobNumber: string,
    @Body() dto: UpdateJobDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobListItem> {
    return this.jobs.update(jobNumber, dto, req.staffId);
  }

  /** 改派负责人（**Web 调试端专用**，App 不得调用；不发 WS 事件） */
  @Patch(':jobNumber/assignee')
  reassign(
    @Param('jobNumber') jobNumber: string,
    @Body() dto: ReassignJobDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobListItem> {
    return this.jobs.reassign(jobNumber, dto.assigneeId, req.staffId);
  }

  /** 修改工单状态（**Web 调试端专用**，App 不得调用；不发 WS 事件） */
  @Patch(':jobNumber/status')
  changeStatus(
    @Param('jobNumber') jobNumber: string,
    @Body() dto: ChangeJobStatusDto,
    @Req() req: RequestWithTrace,
  ): Promise<JobListItem> {
    return this.jobs.changeStatus(jobNumber, dto.status, req.staffId);
  }
}
