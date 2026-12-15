import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PartStatus } from '../../../generated/prisma/enums.js';

export class CreatePartDto {
  @IsString()
  @Length(1, 16)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'code 只能包含字母、数字、下划线与连字符',
  })
  readonly code!: string;

  @IsString()
  @Length(1, 200)
  readonly nameZh!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  readonly nameEn?: string;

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
  readonly maxStock?: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  readonly price!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  readonly cost?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  readonly maxDiscount?: number;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/, { message: 'currency 必须是 3 位大写货币代码' })
  readonly currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  readonly iconUrl?: string;

  @IsOptional()
  @IsEnum(PartStatus)
  readonly status?: PartStatus;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  readonly modelCodes?: string[];
}
