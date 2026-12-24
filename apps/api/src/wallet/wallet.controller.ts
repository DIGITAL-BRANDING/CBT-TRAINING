import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { FundWalletDto, WalletPayoutDto } from './wallet.dto';
import { WalletService } from './wallet.service';

@ApiTags('wallet')
@Controller('wallet')
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get() @Auth()
  overview(@CurrentUser() user: AuthUser) { return this.wallet.overview(user.id); }

  @Get('banks') @Auth()
  banks() { return this.wallet.banks(); }

  @Post('fund') @Auth()
  fund(@CurrentUser() user: AuthUser, @Body() dto: FundWalletDto) { return this.wallet.fund(user.id, dto); }

  @Post('fund/:reference/verify') @Auth()
  verifyFunding(@CurrentUser() user: AuthUser, @Param('reference') reference: string) { return this.wallet.verifyFunding(user.id, reference); }

  @Post('transfers') @Auth()
  payout(@CurrentUser() user: AuthUser, @Body() dto: WalletPayoutDto) { return this.wallet.payout(user.id, dto); }

  @Post('transfers/:reference/refresh') @Auth()
  refreshPayout(@CurrentUser() user: AuthUser, @Param('reference') reference: string) { return this.wallet.refreshPayout(user.id, reference); }

  // KatPay webhook. Public on purpose (KatPay cannot log in). Dynamic transfer events are re-checked
  // through KatPay's authenticated API; permanent-account events are matched to an account and provider
  // reference and posted atomically, so retries cannot double-credit a wallet.
  @Post('katpay/callback') @HttpCode(200) @Throttle({ default: { limit: 120, ttl: 60_000 } })
  katpayCallback(@Body() body: unknown) { return this.wallet.handleKatpayCallback(body); }
}
