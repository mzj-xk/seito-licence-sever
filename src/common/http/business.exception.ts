import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-codes.js';

/**
 * 业务异常：同时携带 HTTP 状态码与业务 code（见 docs/03-api-contract.md §1.2）。
 */
export class BusinessException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }
}

export class JobNotFoundException extends BusinessException {
  constructor(jobId: string) {
    super(
      HttpStatus.NOT_FOUND,
      ErrorCode.JOB_NOT_FOUND,
      `Job ${jobId} not found`,
    );
  }
}

export class ClientNotFoundException extends BusinessException {
  constructor(clientCode: string) {
    super(
      HttpStatus.NOT_FOUND,
      ErrorCode.CLIENT_NOT_FOUND,
      `Client ${clientCode} not found`,
    );
  }
}

export class ShopNotFoundException extends BusinessException {
  constructor(shopCode: string) {
    super(
      HttpStatus.NOT_FOUND,
      ErrorCode.SHOP_NOT_FOUND,
      `Shop ${shopCode} not found`,
    );
  }
}

export class HardwareNotFoundException extends BusinessException {
  constructor(sn: string) {
    super(
      HttpStatus.NOT_FOUND,
      ErrorCode.HARDWARE_NOT_FOUND,
      `Hardware ${sn} not found`,
    );
  }
}

export class StaffNotFoundException extends BusinessException {
  constructor(staffId: string) {
    super(
      HttpStatus.NOT_FOUND,
      ErrorCode.STAFF_NOT_FOUND,
      `Staff ${staffId} not found`,
    );
  }
}

export class PartNotFoundException extends BusinessException {
  constructor(code: string) {
    super(
      HttpStatus.NOT_FOUND,
      ErrorCode.PART_NOT_FOUND,
      `Part ${code} not found`,
    );
  }
}

export class ModelNotFoundException extends BusinessException {
  constructor(code: string) {
    super(
      HttpStatus.NOT_FOUND,
      ErrorCode.MODEL_NOT_FOUND,
      `Model ${code} not found`,
    );
  }
}

export class StaffEmailMissingException extends BusinessException {
  constructor(staffId: string) {
    super(
      HttpStatus.BAD_REQUEST,
      ErrorCode.STAFF_EMAIL_MISSING,
      `Staff ${staffId} has no email bound`,
    );
  }
}

/** 验证码错误：HTTP 用 400，避免客户端把登录失败当成「token 失效」 */
export class OtpInvalidException extends BusinessException {
  constructor(readonly remainingAttempts: number) {
    super(HttpStatus.BAD_REQUEST, ErrorCode.OTP_INVALID, 'OTP does not match', {
      remainingAttempts,
    });
  }
}

export class OtpExpiredException extends BusinessException {
  constructor() {
    super(
      HttpStatus.BAD_REQUEST,
      ErrorCode.OTP_EXPIRED,
      'OTP expired or not requested',
    );
  }
}

export class OtpAttemptsExceededException extends BusinessException {
  constructor() {
    super(
      HttpStatus.BAD_REQUEST,
      ErrorCode.OTP_ATTEMPTS_EXCEEDED,
      'OTP attempts exceeded, request a new code',
    );
  }
}

export class MailSendFailedException extends BusinessException {
  constructor(cause?: unknown) {
    super(
      HttpStatus.INTERNAL_SERVER_ERROR,
      ErrorCode.MAIL_SEND_FAILED,
      'Failed to send email',
      cause instanceof Error ? { reason: cause.message } : undefined,
    );
  }
}

/** 缺少 token 或 token 失效：HTTP 401 + 401100 */
export class SessionInvalidException extends BusinessException {
  constructor(message = 'Missing or invalid session token') {
    super(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHORIZED, message);
  }
}
