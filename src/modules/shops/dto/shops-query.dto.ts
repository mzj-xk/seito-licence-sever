import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ShopsQueryDto {
  /** 按门店名称或门店编码模糊搜索 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  readonly kw?: string;
}
