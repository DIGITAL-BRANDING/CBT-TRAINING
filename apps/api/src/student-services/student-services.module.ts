import { Module } from '@nestjs/common';
import { KtechService } from './ktech.service';
import { StudentServicesController } from './student-services.controller';
import { StudentServicesService } from './student-services.service';
import { WalletModule } from '../wallet/wallet.module';
import { PricingModule } from '../pricing/pricing.module';

@Module({ imports: [WalletModule, PricingModule], controllers: [StudentServicesController], providers: [KtechService, StudentServicesService] })
export class StudentServicesModule {}
