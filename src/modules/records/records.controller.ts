import {
  Body,
  Controller,
  Post,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  BusinessException,
  SessionInvalidException,
} from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';
import { recordSubmitSchema } from './record-submit.schema.js';
import type { RecordSubmitPayload } from './record-submit.schema.js';
import { RecordsService } from './records.service.js';
import type { RecordSubmitResult } from './records.service.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

/**
 * 维修单提交：App 一次 multipart 请求完成「记录 + 签名/照片 + 生成电子维修单」。
 * 契约见 `docs/record-submit-contract.md`。
 */
@Controller('records')
export class RecordsController {
  constructor(private readonly records: RecordsService) {}

  @Post('submit')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'signature', maxCount: 1 },
        { name: 'photos', maxCount: 20 },
      ],
      { limits: { fileSize: MAX_FILE_BYTES, files: 21 } },
    ),
  )
  submit(
    @Body('payload') payloadText: string,
    @UploadedFiles()
    files: {
      signature?: Express.Multer.File[];
      photos?: Express.Multer.File[];
    },
    @Req() req: RequestWithTrace,
  ): Promise<RecordSubmitResult> {
    const staffId = req.staffId?.trim();

    if (!staffId) {
      throw new SessionInvalidException();
    }

    return this.records.submit(
      this.parsePayload(payloadText),
      files ?? {},
      staffId,
    );
  }

  private parsePayload(text: string): RecordSubmitPayload {
    if (!text) {
      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        'payload is required',
      );
    }

    let json: unknown;

    try {
      json = JSON.parse(text);
    } catch {
      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        'payload is not valid JSON',
      );
    }

    const parsed = recordSubmitSchema.safeParse(json);

    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const path = issue?.path.join('.') || '(root)';

      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        `Invalid payload: ${path} ${issue?.message ?? ''}`.trim(),
      );
    }

    return parsed.data;
  }
}
