import {
  Controller,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BusinessException } from '../../common/http/business.exception.js';
import { ErrorCode } from '../../common/http/error-codes.js';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_MIME = /^image\/(png|jpe?g|webp|gif)$/;

const EXT_BY_MIME: Readonly<Record<string, string>> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export interface UploadResult {
  url: string;
  size: number;
  mimeType: string;
}

@Controller('uploads')
export class UploadsController {
  constructor(private readonly config: ConfigService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_SIZE },
      fileFilter: (_req, file, callback) => {
        if (!ALLOWED_MIME.test(file.mimetype)) {
          callback(
            new BusinessException(
              HttpStatus.UNSUPPORTED_MEDIA_TYPE,
              ErrorCode.UNSUPPORTED_MEDIA_TYPE,
              'Only png/jpeg/webp/gif images are allowed',
            ),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  async upload(
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<UploadResult> {
    if (!file) {
      throw new BusinessException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_FAILED,
        'file is required',
      );
    }

    const dir = this.uploadDir();
    await mkdir(dir, { recursive: true });

    const ext = extname(file.originalname).toLowerCase() ||
      EXT_BY_MIME[file.mimetype] ||
      '.bin';
    const fileName = `${randomUUID()}${ext}`;
    await writeFile(join(dir, fileName), file.buffer);

    return {
      url: `/uploads/${fileName}`,
      size: file.size,
      mimeType: file.mimetype,
    };
  }

  private uploadDir(): string {
    return this.config.get<string>('UPLOAD_DIR') ?? join(process.cwd(), 'uploads');
  }
}
