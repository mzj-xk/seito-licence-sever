import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ApiEnvelope } from './envelope.js';
import { DEFAULT_CODE_BY_STATUS, ErrorCode } from './error-codes.js';
import type { RequestWithTrace } from './request-with-trace.js';
import { TRACE_ID_HEADER } from './trace-id.middleware.js';

interface NormalizedError {
  code: number;
  message: string;
  details?: unknown;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<RequestWithTrace>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const error = this.normalize(exception, status);

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        { traceId: req.traceId, path: req.originalUrl, message: error.message },
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    const body: ApiEnvelope<unknown> = {
      code: error.code,
      message: error.message,
      data: error.details ?? null,
      traceId: req.traceId,
      timestamp: new Date().toISOString(),
    };

    res.status(status).header(TRACE_ID_HEADER, req.traceId).json(body);
  }

  private normalize(exception: unknown, status: number): NormalizedError {
    const fallbackCode = DEFAULT_CODE_BY_STATUS[status] ?? ErrorCode.INTERNAL;

    if (exception instanceof HttpException) {
      const response = exception.getResponse();

      if (typeof response === 'string') {
        return { code: fallbackCode, message: response };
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
        code: typeof body.code === 'number' ? body.code : fallbackCode,
        message,
        details: body.details,
      };
    }

    return { code: ErrorCode.INTERNAL, message: 'Internal server error' };
  }
}
