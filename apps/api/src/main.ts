import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Behind Railway's proxy: without this every student looks like the same IP and shares one rate limit.
  app.set('trust proxy', 1);
  const isProd = process.env.NODE_ENV === 'production';
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);

  app.use(helmet());
  // Books typed into the admin panel are larger than the 100 KB default.
  app.useBodyParser('json', { limit: '2mb' });
  app.enableCors({ origin: isProd ? origins : true, credentials: true });
  app.setGlobalPrefix('v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();

  const doc = new DocumentBuilder()
    .setTitle('Kindness CBT API')
    .setDescription('Question bank, bulk import and CBT exam sessions')
    .setVersion('0.1')
    .addBearerAuth()
    .build();
  // API docs are hidden in production unless ENABLE_DOCS=true.
  if (!isProd || process.env.ENABLE_DOCS === 'true') {
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc));
  }

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`Kindness CBT API on http://localhost:${port}/v1  (docs: /docs)`);
}
bootstrap();
