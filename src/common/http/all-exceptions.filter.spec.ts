import type { ArgumentsHost } from '@nestjs/common';
import {
  BadRequestException,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';
import { ErrorCode } from './error-codes.js';
import { JobNotFoundException } from './business.exception.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

interface Captured {
  status: number;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

function runFilter(exception: unknown): Captured {
  const captured: Captured = { status: 0, headers: {}, body: {} };

  const res = {
    status(code: number) {
      captured.status = code;
      return this;
    },
    header(name: string, value: string) {
      captured.headers[name] = value;
      return this;
    },
    getHeader(name: string) {
      return captured.headers[name];
    },
    json(payload: Record<string, unknown>) {
      captured.body = payload;
      return this;
    },
  } as unknown as Response;

  const host = {
    switchToHttp: () => ({
      getResponse: () => res,
      getRequest: () => ({ traceId: 'trace-1', originalUrl: '/test' }),
    }),
  } as unknown as ArgumentsHost;

  new AllExceptionsFilter().catch(exception, host);

  return captured;
}

function prismaError(code: string): Prisma.PrismaClientKnownRequestError {
  const error = Object.create(
    Prisma.PrismaClientKnownRequestError.prototype,
  ) as Prisma.PrismaClientKnownRequestError;
  Object.assign(error, { code, message: `prisma ${code}` });
  return error;
}

describe('AllExceptionsFilter', () => {
  it('具名业务异常保留 HTTP 状态与业务码', () => {
    const result = runFilter(new JobNotFoundException('J1'));

    expect(result.status).toBe(404);
    expect(result.body.code).toBe(ErrorCode.JOB_NOT_FOUND);
    expect(result.body.traceId).toBe('trace-1');
  });

  it('通用 404 使用「资源不存在」而不是工单码', () => {
    const result = runFilter(new NotFoundException('Cannot GET /api/nope'));

    expect(result.status).toBe(404);
    expect(result.body.code).toBe(ErrorCode.NOT_FOUND);
  });

  it('413 映射到文件过大码', () => {
    const result = runFilter(new PayloadTooLargeException('File too large'));

    expect(result.status).toBe(413);
    expect(result.body.code).toBe(ErrorCode.FILE_TOO_LARGE);
  });

  it('415 映射到媒体类型码', () => {
    const result = runFilter(new UnsupportedMediaTypeException('nope'));

    expect(result.status).toBe(415);
    expect(result.body.code).toBe(ErrorCode.UNSUPPORTED_MEDIA_TYPE);
  });

  it('非法 JSON 不暴露解析器内部信息', () => {
    const result = runFilter(
      new BadRequestException(
        "Expected property name or '}' in JSON at position 1",
      ),
    );

    expect(result.status).toBe(400);
    expect(result.body.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(result.body.message).toBe('Malformed JSON body');
  });

  it('Prisma 唯一约束冲突映射为 409', () => {
    const result = runFilter(prismaError('P2002'));

    expect(result.status).toBe(409);
    expect(result.body.code).toBe(ErrorCode.CONFLICT);
    expect(result.body.data).toEqual({ prismaCode: 'P2002' });
  });

  it('Prisma 记录不存在映射为 404', () => {
    const result = runFilter(prismaError('P2025'));

    expect(result.status).toBe(404);
    expect(result.body.code).toBe(ErrorCode.NOT_FOUND);
  });

  it('未映射的 Prisma 错误回落到 500', () => {
    const result = runFilter(prismaError('P2034'));

    expect(result.status).toBe(500);
    expect(result.body.code).toBe(ErrorCode.INTERNAL);
  });

  it('未知异常返回 500 且不泄露细节', () => {
    const result = runFilter(new Error('database exploded'));

    expect(result.status).toBe(500);
    expect(result.body.code).toBe(ErrorCode.INTERNAL);
    expect(result.body.message).toBe('Internal server error');
  });
});
