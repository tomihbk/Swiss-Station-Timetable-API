import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import type { Env } from './config/env';

export function configureApp(app: NestExpressApplication, config: ConfigService<Env, true>): void {
  app.setGlobalPrefix(config.get('API_VERSION', { infer: true }));
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  app.disable('x-powered-by');
  // Behind Caddy/nginx: trust the first proxy so rate limiting sees the real client IP
  app.set('trust proxy', 1);
  const origins = config.get('CORS_ORIGINS', { infer: true });
  if (origins) app.enableCors({ origin: origins.split(',').map((o) => o.trim()), methods: ['GET'] });
  app.enableShutdownHooks();
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  configureApp(app, config);
  await app.listen(config.get('APP_PORT', { infer: true }), '0.0.0.0');
}

if (require.main === module) void bootstrap();
