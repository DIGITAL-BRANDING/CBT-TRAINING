import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ADMIN_PATH, mountAdminPanel } from './admin/admin';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  // Behind Railway's proxy: without this every student looks like the same IP and shares one rate limit.
  app.set('trust proxy', 1);
  const isProd = process.env.NODE_ENV === 'production';
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);

  // AdminJS needs inline scripts, so only its own pages go without a content security policy.
  const apiHeaders = helmet();
  const panelHeaders = helmet({ contentSecurityPolicy: false });
  app.use((req, res, next) => (req.path === ADMIN_PATH || req.path.startsWith(ADMIN_PATH + '/') ? panelHeaders : apiHeaders)(req, res, next));
  // The panel is mounted before the body parsers because it reads request bodies itself.
  try {
    await mountAdminPanel(app);
  } catch (error) {
    // A panel problem must not take the student API down.
    console.error('Admin panel failed to start:', error);
  }
  // Books typed into the board are larger than the 100 KB default.
  app.useBodyParser('json', { limit: '2mb' });
  app.useBodyParser('urlencoded', { extended: true });
  app.enableCors({ origin: isProd ? origins : true, credentials: true });
  app.setGlobalPrefix('v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();

  const doc = new DocumentBuilder()
    .setTitle('Kindness One API')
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
  console.log(`Kindness One API on http://localhost:${port}/v1  (docs: /docs)`);
}
bootstrap();
