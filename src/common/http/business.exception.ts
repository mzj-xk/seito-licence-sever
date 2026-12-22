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

export class ServiceRecordNotFoundException extends BusinessException {
  constructor(srNo: string) {
    super(
      HttpStatus.NOT_FOUND,
      ErrorCode.SERVICE_RECORD_NOT_FOUND,
      `Service record ${srNo} not found`,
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

/** 工单不是 open 状态，不允许改负责人进度：403 + 403102 */
export class JobNotOpenException extends BusinessException {
  constructor(jobNumber: string, status: string | null) {
    super(
      HttpStatus.FORBIDDEN,
      ErrorCode.JOB_STATE_INVALID,
      `Job ${jobNumber} is not open`,
      { jobNumber, status },
    );
  }
}

/** 负责人进度不允许该迁移：403 + 403102 */
export class JobStateInvalidException extends BusinessException {
  constructor(from: string, to: string) {
    super(
      HttpStatus.FORBIDDEN,
      ErrorCode.JOB_STATE_INVALID,
      `Staff status cannot change from ${from} to ${to}`,
      { from, to },
    );
  }
}

/** 围栏开启时到場缺少坐标：400 + 400100 */
export class GeofenceLocationRequiredException extends BusinessException {
  constructor(jobNumber: string) {
    super(
      HttpStatus.BAD_REQUEST,
      ErrorCode.VALIDATION_FAILED,
      'Arrival coordinates (lat/lng) are required',
      { jobNumber, fields: ['lat', 'lng'] },
    );
  }
}

/** 超出围栏半径：403 + 403101，data 带距离与门店坐标（GCJ-02） */
export class GeofenceRejectedException extends BusinessException {
  constructor(
    distanceM: number,
    radiusM: number,
    shop: { lat: number; lng: number },
  ) {
    super(
      HttpStatus.FORBIDDEN,
      ErrorCode.GEOFENCE_REJECT,
      `Too far from shop: ${Math.round(distanceM)}m > ${radiusM}m`,
      {
        distanceM: Math.round(distanceM),
        radiusM,
        shopLat: shop.lat,
        shopLng: shop.lng,
      },
    );
  }
}

export class StaffInactiveException extends BusinessException {
  constructor(staffId: string, status: string | null) {
    super(
      HttpStatus.FORBIDDEN,
      ErrorCode.STAFF_INACTIVE,
      `Staff ${staffId} is not active`,
      { staffId, status },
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

/** 验证码重发冷却期：HTTP 429 + 429200，details 带剩余秒数与冷却截止时间 */
export class OtpSendCooldownException extends BusinessException {
  constructor(retryAfterSec: number, cooldownEndsAt: Date) {
    super(
      HttpStatus.TOO_MANY_REQUESTS,
      ErrorCode.OTP_SEND_COOLDOWN,
      `Please wait ${retryAfterSec}s before requesting a new code`,
      { retryAfterSec, cooldownEndsAt: cooldownEndsAt.toISOString() },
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

/** 会话被新登录顶掉：旧设备收到 401101，客户端应提示「已在其他装置登入」 */
export class SessionRevokedException extends BusinessException {
  constructor() {
    super(
      HttpStatus.UNAUTHORIZED,
      ErrorCode.SESSION_REVOKED,
      'Session was signed out on another device',
    );
  }
}

/** 会话自然过期：401102 */
export class SessionExpiredException extends BusinessException {
  constructor() {
    super(HttpStatus.UNAUTHORIZED, ErrorCode.SESSION_EXPIRED, 'Session expired');
  }
}

/** 该工号已有活跃会话：登录需带 force=true 二次确认，否则返回 409200 */
export class SessionActiveException extends BusinessException {
  constructor(staffId: string) {
    super(
      HttpStatus.CONFLICT,
      ErrorCode.SESSION_ACTIVE,
      `Staff ${staffId} already has an active session`,
      { staffId },
    );
  }
}
