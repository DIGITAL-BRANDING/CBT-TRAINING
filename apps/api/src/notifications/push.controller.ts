import { Body, Controller, Get, Post } from '@nestjs/common';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { PushEndpointDto, PushSubscriptionDto } from './push.dto';
import { PushService } from './push.service';

@Controller('push')
@Auth()
export class PushController {
  constructor(private readonly push: PushService) {}
  @Get('config') config() { return this.push.publicConfig(); }
  @Post('subscriptions') subscribe(@CurrentUser() user: AuthUser, @Body() dto: PushSubscriptionDto) { return this.push.subscribe(user.id, dto); }
  @Post('unsubscribe') unsubscribe(@CurrentUser() user: AuthUser, @Body() dto: PushEndpointDto) { return this.push.unsubscribe(user.id, dto.endpoint); }
  @Post('test') test(@CurrentUser() user: AuthUser, @Body() dto: PushEndpointDto) { return this.push.test(user.id, dto.endpoint); }
}
