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
