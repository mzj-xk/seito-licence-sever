import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PartStatus } from '../../../generated/prisma/enums.js';

export const PART_SORTS = ['min_stock_desc', 'code_asc'] as const;
export type PartSort = (typeof PART_SORTS)[number];

export class ListPartsQueryDto {
  /** 按零件编号、中文名或英文名模糊搜索 */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  readonly kw?: string;

  /** 只看某个型号的合用零件 */
  @IsOptional()
  @IsString()
  @MaxLength(16)
  readonly modelCode?: string;

  @IsOptional()
  @IsIn(PART_SORTS)
  readonly sort?: PartSort;

  @IsOptional()
  @IsEnum(PartStatus)
  readonly status?: PartStatus;
}
