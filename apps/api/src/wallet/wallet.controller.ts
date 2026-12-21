import { Body, Controller, Get, Param, Post } from '@nestjs/common';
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

  // KatPay requires a callback URL for transfer-payments. Funding is verified
  // against KatPay's authenticated status endpoint by the signed-in user.
  @Post('katpay/callback')
  callbackAck() { return { received: true }; }
}
