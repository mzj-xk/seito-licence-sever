import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

export class ListPartsQueryDto {
  /** 匹配编号 / 中文名 / 英文名 */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  readonly kw?: string;

  @IsOptional()
  @IsString()
  @Length(1, 32)
  readonly modelCode?: string;

  @IsOptional()
  @IsIn(['code_asc', 'min_stock_desc'])
  readonly sort?: 'code_asc' | 'min_stock_desc';

  @IsOptional()
  @IsIn(['ACTIVE', 'DISCONTINUED'])
  readonly status?: 'ACTIVE' | 'DISCONTINUED';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  readonly limit?: number;
}

export class ListModelPartsQueryDto {
  @IsOptional()
  @IsString()
  @Length(1, 64)
  readonly kw?: string;

  @IsOptional()
  @IsIn(['code_asc', 'min_stock_desc'])
  readonly sort?: 'code_asc' | 'min_stock_desc';
}
