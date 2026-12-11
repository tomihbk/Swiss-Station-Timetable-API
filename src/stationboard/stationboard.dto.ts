import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import type { Language } from 'ojp-sdk';
import { LANGUAGES } from '../common/language';
import type { BoardType } from './stationboard.types';

export class StationboardQueryDto {
  /** DIDOK number (8507000) or SLOID (ch:1:sloid:7000) */
  @IsString()
  @Matches(/^(\d{7}|ch:\d+:sloid:\d+(:[\w-]*)*)$/, {
    message: 'stop must be a DIDOK number (e.g. 8507000) or a SLOID (e.g. ch:1:sloid:7000)',
  })
  stop!: string;

  @IsOptional()
  @IsIn(['departure', 'arrival'])
  type: BoardType = 'departure';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  /** Swiss local wall time "YYYY-MM-DDTHH:mm"; omitted = now */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, { message: 'time must look like 2026-12-09T18:30 (Swiss local time)' })
  time?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(LANGUAGES)
  lang: Language = 'en';
}
