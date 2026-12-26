import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { QuestionsModule } from './questions/questions.module';
import { ImportModule } from './import/import.module';
import { SessionsModule } from './sessions/sessions.module';
import { HealthController } from './health.controller';
import { StudentServicesModule } from './student-services/student-services.module';
import { WalletModule } from './wallet/wallet.module';
import { LearningModule } from './learning/learning.module';
import { PricingModule } from './pricing/pricing.module';
import { PermissionsGuard } from './common/permissions';
import { AlocModule } from './aloc/aloc.module';
import { CommerceModule } from './commerce/commerce.module';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    CatalogModule,
    QuestionsModule,
    ImportModule,
    SessionsModule,
    StudentServicesModule,
    WalletModule,
    PricingModule,
    LearningModule,
    AlocModule,
    CommerceModule,
    NotificationsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    PermissionsGuard,
  ],
})
export class AppModule {}
