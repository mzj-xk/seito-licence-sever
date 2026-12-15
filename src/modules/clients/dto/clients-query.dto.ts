import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ClientsQueryDto {
  /** 按客户名称或客户编码模糊搜索 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  readonly kw?: string;
}
