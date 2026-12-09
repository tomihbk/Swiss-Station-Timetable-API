import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.setGlobalPrefix(process.env.API_VERSION!);
  await app.listen(process.env.APP_PORT!);
}
bootstrap();
