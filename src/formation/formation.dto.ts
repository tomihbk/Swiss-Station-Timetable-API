import { IsString, Matches } from 'class-validator';

export class FormationQueryDto {
  /** Transport company number, as in a board event's line.operator */
  @IsString()
  @Matches(/^\d{1,4}$/, { message: 'operator must be a transport company number, e.g. 11' })
  operator!: string;

  @IsString()
  @Matches(/^\d{1,6}$/, { message: 'train must be a train number, e.g. 829' })
  train!: string;

  /** Operating day, YYYY-MM-DD */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must look like 2026-12-11' })
  date!: string;

  /** The board's stop: DIDOK number (8507000) or SLOID (ch:1:sloid:7000) */
  @IsString()
  @Matches(/^(\d{7}|ch:\d+:sloid:\d+(:[\w-]*)*)$/, { message: 'stop must be a DIDOK number or a SLOID' })
  stop!: string;
}
