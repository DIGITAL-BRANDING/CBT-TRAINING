import { Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { KatpayService } from './katpay.service';
import { CommerceModule } from '../commerce/commerce.module';

@Module({ imports: [CommerceModule], controllers: [WalletController], providers: [WalletService, KatpayService], exports: [WalletService] })
export class WalletModule {}
