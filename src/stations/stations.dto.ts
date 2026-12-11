import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import type { Language } from 'ojp-sdk';
import { LANGUAGES } from '../common/language';

export class StationSearchQueryDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 60)
  q!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  limit = 10;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(LANGUAGES)
  lang: Language = 'en';
}

export class NearbyStationsQueryDto {
  /** Switzerland and its border areas only (OJP covers little beyond) */
  @Type(() => Number)
  @IsNumber()
  @Min(45.5)
  @Max(48)
  lat!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(5.5)
  @Max(10.8)
  lon!: number;

  /** Metres */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(3000)
  radius = 1000;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit = 8;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(LANGUAGES)
  lang: Language = 'en';
}
