import { IsOptional, IsString, Length, MaxLength } from 'class-validator';

/** Web 调试端：三行地址 → 坐标 */
export class GeocodeAddressDto {
  @IsString()
  @Length(1, 200)
  readonly address1!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  readonly address2?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  readonly address3?: string;
}
