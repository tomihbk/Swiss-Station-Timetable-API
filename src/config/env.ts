import { plainToInstance, Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUrl, Max, Min, MinLength, validateSync } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class Env {
  @IsIn(['development', 'production', 'test'])
  NODE_ENV: 'development' | 'production' | 'test' = 'development';

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(65535)
  APP_PORT = 3010;

  @Transform(trim)
  @IsString()
  API_VERSION = 'v1';

  @Transform(trim)
  @IsUrl({ require_tld: true, protocols: ['https'] })
  OPEN_TRANSPORT_DATA_API_URL = 'https://api.opentransportdata.swiss/ojp20';

  @Transform(trim)
  @IsString()
  @MinLength(40, { message: 'OPEN_TRANSPORT_DATA_API_TOKEN looks wrong: use the full "eyJ..." token from the API manager' })
  OPEN_TRANSPORT_DATA_API_TOKEN!: string;

  /** Must end in _test, _int or _prod (opentransportdata.swiss convention) */
  @Transform(trim)
  @IsString()
  OJP_REQUESTOR_REF = 'swiss-station-timetable_prod';

  /** Comma separated list of allowed origins; empty = CORS disabled (same-origin via reverse proxy) */
  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1000)
  OJP_TIMEOUT_MS = 10_000;
}

/** Used by ConfigModule: fails fast at boot with a readable message. */
export function validateEnv(raw: Record<string, unknown>): Env {
  // .env files written as "KEY = value" end up with padded keys
  const cleaned = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.trim(), v]));
  const env = plainToInstance(Env, cleaned, { exposeDefaultValues: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length) {
    throw new Error(`Invalid environment:\n${errors.map((e) => ` - ${Object.values(e.constraints ?? {}).join(', ')}`).join('\n')}`);
  }
  return env;
}
