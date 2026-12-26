import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { PublishNotificationDto } from './notification.dto';
import { NotificationsService } from './notifications.service';

@Controller()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications') @Auth()
  list(@CurrentUser() user: AuthUser) { return this.notifications.listForUser(user.id); }

  @Post('notifications/read-all') @Auth()
  readAll(@CurrentUser() user: AuthUser) { return this.notifications.markAllRead(user.id); }

  @Post('notifications/:id/read') @Auth()
  read(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) { return this.notifications.markRead(user.id, id); }

  @Post('admin/notifications') @Auth(Role.ADMIN, Role.EDITOR)
  publish(@CurrentUser() user: AuthUser, @Body() dto: PublishNotificationDto) { return this.notifications.publish(dto, user.id); }
}
