import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ShopsQueryDto {
  /** 按店铺名称或客户编码模糊搜索 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  readonly kw?: string;
}
