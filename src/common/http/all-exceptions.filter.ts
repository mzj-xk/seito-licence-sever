import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';
import type { ApiEnvelope } from './envelope.js';
import { DEFAULT_CODE_BY_STATUS, ErrorCode } from './error-codes.js';
import type { RequestWithTrace } from './request-with-trace.js';
import { TRACE_ID_HEADER } from './trace-id.middleware.js';

interface NormalizedError {
  status: number;
  code: number;
  message: string;
  details?: unknown;
}

/** Prisma 已知错误 → HTTP 状态与业务码 */
const PRISMA_ERRORS: Readonly<
  Record<string, { status: HttpStatus; code: ErrorCode; message: string }>
> = {
  P2002: {
    status: HttpStatus.CONFLICT,
    code: ErrorCode.CONFLICT,
    message: 'Unique constraint violated',
  },
  P2003: {
    status: HttpStatus.CONFLICT,
    code: ErrorCode.CONFLICT,
    message: 'Foreign key constraint violated',
  },
  P2025: {
    status: HttpStatus.NOT_FOUND,
    code: ErrorCode.NOT_FOUND,
    message: 'Record not found',
  },
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<RequestWithTrace>();

    const error = this.normalize(exception);

    if (error.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        { traceId: req.traceId, path: req.originalUrl, message: error.message },
        exception instanceof Error ? exception.stack : undefined,
      );
    } else {
      this.logger.warn(
        `${error.code} ${req.method} ${req.originalUrl} staff=${
          req.staffId?.trim() || '-'
        } trace=${req.traceId}`,
      );
    }

    const retryAfter = res.getHeader('Retry-After');
    const details =
      error.status === HttpStatus.TOO_MANY_REQUESTS && retryAfter !== undefined
        ? { retryAfterSec: Number(retryAfter) }
        : error.details;

    const body: ApiEnvelope<unknown> = {
      code: error.code,
      message: error.message,
      data: details ?? null,
      traceId: req.traceId,
      timestamp: new Date().toISOString(),
    };

    res.status(error.status).header(TRACE_ID_HEADER, req.traceId).json(body);
  }

  private normalize(exception: unknown): NormalizedError {
    const prismaError = this.normalizePrisma(exception);
    if (prismaError) {
      return prismaError;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const fallbackCode = DEFAULT_CODE_BY_STATUS[status] ?? ErrorCode.INTERNAL;
      const response = exception.getResponse();

      if (typeof response === 'string') {
        return {
          status,
          code: fallbackCode,
          message: this.sanitizeMessage(response, status),
        };
      }

      const body = response as {
        code?: unknown;
        message?: unknown;
        details?: unknown;
      };
      const rawMessage = body.message;
      const message = Array.isArray(rawMessage)
        ? rawMessage.join('; ')
        : typeof rawMessage === 'string'
          ? rawMessage
          : exception.message;

      return {
        status,
        code: typeof body.code === 'number' ? body.code : fallbackCode,
        message: this.sanitizeMessage(message, status),
        details: body.details,
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ErrorCode.INTERNAL,
      message: 'Internal server error',
    };
  }

  private normalizePrisma(exception: unknown): NormalizedError | null {
    if (!(exception instanceof Prisma.PrismaClientKnownRequestError)) {
      return null;
    }

    const mapped = PRISMA_ERRORS[exception.code];

    if (!mapped) {
      return null;
    }

    return {
      status: mapped.status,
      code: mapped.code,
      message: mapped.message,
      details: { prismaCode: exception.code },
    };
  }

  /** 不把解析器/驱动的内部信息直接暴露给客户端 */
  private sanitizeMessage(message: string, status: number): string {
    if (status === HttpStatus.BAD_REQUEST && /JSON/i.test(message)) {
      return 'Malformed JSON body';
    }

    if (status === HttpStatus.TOO_MANY_REQUESTS) {
      return 'Too many requests';
    }

    return message;
  }
}
