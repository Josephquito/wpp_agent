import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as dotenv from 'dotenv';

dotenv.config();
async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? 'http://localhost:4200')
      .split(',')
      .map((o) => o.trim()),
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    // El front manda estos headers en todas sus peticiones
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'x-company-id',
      'x-user-date',
      'x-user-timezone',
    ],
  });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
