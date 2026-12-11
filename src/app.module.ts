import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { CacheControlInterceptor } from './common/cache-control.interceptor';
import { validateEnv, type Env } from './config/env';
import { FormationModule } from './formation/formation.module';
import { HealthController } from './health/health.controller';
import { OjpModule } from './ojp/ojp.module';
import { StationboardModule } from './stationboard/stationboard.module';
import { StationsModule } from './stations/stations.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv, cache: true }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const env = config.get('NODE_ENV', { infer: true });
        const dev = env === 'development';
        return {
          pinoHttp: {
            level: env === 'test' ? 'silent' : dev ? 'debug' : 'info',
            transport: dev ? { target: 'pino-pretty', options: { colorize: true, singleLine: true } } : undefined,
            autoLogging: { ignore: (req) => req.url?.includes('/health') ?? false },
            redact: ['req.headers.authorization', 'req.headers.cookie'],
          },
        };
      },
    }),
    // Per-client rate limit, protects the shared OJP quota
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    OjpModule,
    StationboardModule,
    StationsModule,
    FormationModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: CacheControlInterceptor },
  ],
})
export class AppModule {}
