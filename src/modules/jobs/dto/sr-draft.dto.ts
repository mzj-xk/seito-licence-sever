import { IsObject } from 'class-validator';

/** 维修草稿：payload 结构由客户端定义，服务端只校验它是对象（大小在 service 里限） */
export class SaveDraftDto {
  @IsObject()
  readonly payload!: Record<string, unknown>;
}
