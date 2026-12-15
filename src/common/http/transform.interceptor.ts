import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import type { ApiEnvelope } from './envelope.js';
import { ErrorCode } from './error-codes.js';
import type { RequestWithTrace } from './request-with-trace.js';

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ApiEnvelope<T>
> {
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiEnvelope<T>> {
    const req = context.switchToHttp().getRequest<RequestWithTrace>();

    return next.handle().pipe(
      map((data) => ({
        code: ErrorCode.OK,
        message: 'OK',
        data: data ?? null,
        traceId: req.traceId,
        timestamp: new Date().toISOString(),
      })),
    );
  }
}
