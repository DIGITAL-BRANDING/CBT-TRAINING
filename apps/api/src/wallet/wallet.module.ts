import { Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { KatpayService } from './katpay.service';

@Module({ controllers: [WalletController], providers: [WalletService, KatpayService], exports: [WalletService] })
export class WalletModule {}
