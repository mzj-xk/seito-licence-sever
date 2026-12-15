import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PartStatus } from '../../../generated/prisma/enums.js';

export class UpdatePartDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  readonly nameZh?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  readonly nameEn?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  readonly stock?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  readonly minStock?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  readonly maxStock?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  readonly price?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  readonly cost?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  readonly maxDiscount?: number | null;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/, { message: 'currency 必须是 3 位大写货币代码' })
  readonly currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  readonly iconUrl?: string | null;

  @IsOptional()
  @IsEnum(PartStatus)
  readonly status?: PartStatus;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  readonly modelCodes?: string[];
}
