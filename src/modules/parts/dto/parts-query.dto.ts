import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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

  /** true 时列表额外返回每个零件的 modelCodes（默认只返回 modelCount） */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  readonly includeModelCodes?: boolean;
}

export class ListModelsQueryDto {
  /** 匹配型号编号 / 中文名 / 英文名 */
  @IsOptional()
  @IsString()
  @Length(1, 64)
  readonly kw?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2000)
  readonly limit?: number;
}
