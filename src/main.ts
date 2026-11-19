import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { applySecurity } from './config/security.js';

async function bootstrap(): Promise<void> {
  try {
    process.loadEnvFile?.();
  } catch {
    // Archivo .env no encontrado o no requerido en producción
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  applySecurity(app);

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
