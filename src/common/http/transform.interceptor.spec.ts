import { StreamableFile } from '@nestjs/common';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor.js';
import type { RequestWithTrace } from './request-with-trace.js';

function context(): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ traceId: 'trace-1' }) as RequestWithTrace,
    }),
  } as unknown as ExecutionContext;
}

function handler(data: unknown): CallHandler {
  return { handle: () => of(data) };
}

describe('TransformInterceptor', () => {
  const interceptor = new TransformInterceptor<unknown>();

  it('普通响应套信封', async () => {
    const result = await new Promise((resolve) =>
      interceptor
        .intercept(context(), handler({ ok: true }))
        .subscribe((value) => resolve(value)),
    );

    expect(result).toMatchObject({
      code: 200000,
      message: 'OK',
      data: { ok: true },
      traceId: 'trace-1',
    });
  });

  it('StreamableFile 原样透传（不套信封）', async () => {
    const file = new StreamableFile(Readable.from([Buffer.from('jpg')]));

    const result = await new Promise((resolve) =>
      interceptor
        .intercept(context(), handler(file))
        .subscribe((value) => resolve(value)),
    );

    expect(result).toBe(file);
  });
});
