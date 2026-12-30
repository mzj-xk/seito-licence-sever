import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  Controller,
  Logger,
  Post,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { BusinessException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import type { RequestWithTrace } from '../../common/http/request-with-trace.js';

const MAX_BYTES = 5 * 1024 * 1024;

/** MIME → 存储扩展名；不信任客户端文件名，按类型定扩展名 */
const MIME_EXT = new Map([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

export interface UploadResult {
  url: string;
  size: number;
  mimeType: string;
}

/**
 * 图片上传：维修照片（P15-P17）与手写签名（P21）。
 * 只接受 png/jpeg/webp/gif、≤5MB；写入 `UPLOAD_DIR`（默认 `<repo>/uploads`），
 * 返回 `/uploads/<uuid>.<ext>`，数据库只存这个 URL。
 */
@Controller('uploads')
export class UploadsController {
  private readonly logger = new Logger(UploadsController.name);

  constructor(private readonly config: ConfigService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_BYTES },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: RequestWithTrace,
  ): Promise<UploadResult> {
    if (!file) {
      throw new BusinessException(
        400,
        ErrorCode.VALIDATION_FAILED,
        'file is required',
      );
    }

    const ext = MIME_EXT.get(file.mimetype);

    if (!ext) {
      throw new BusinessException(
        415,
        ErrorCode.UNSUPPORTED_MEDIA_TYPE,
        'Only png/jpeg/webp/gif are supported',
      );
    }

    const dir =
      this.config.get<string>('UPLOAD_DIR') ?? join(process.cwd(), 'uploads');
    const name = `${randomUUID()}${ext}`;

    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, name), file.buffer);

    this.logger.log(
      `upload staff=${req.staffId?.trim() || '-'} ${file.mimetype} ${
        file.size
      }B → ${name}`,
    );

    return {
      url: `/uploads/${name}`,
      size: file.size,
      mimeType: file.mimetype,
    };
  }
}
