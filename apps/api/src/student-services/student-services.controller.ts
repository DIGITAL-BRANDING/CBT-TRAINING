import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { ConfirmPaymentDto, CreateServiceOrderDto } from './student-services.dto';
import { KtechService, NETWORKS } from './ktech.service';
import { StudentServicesService } from './student-services.service';

@ApiTags('student services')
@Controller('student-services')
export class StudentServicesController {
  constructor(private readonly services: StudentServicesService, private readonly ktech: KtechService) {}

  @Get('availability')
  availability() { return this.services.availability(); }

  @Get('data-plans/:network')
  async plans(@Param('network') network: string) {
    const normalized = network.toUpperCase();
    if (!NETWORKS.some(item => item === normalized)) return { plans: [] };
    return { plans: await this.ktech.plans(normalized as typeof NETWORKS[number]) };
  }

  @Post('orders') @Auth()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateServiceOrderDto) {
    return this.services.create(user.id, dto);
  }

  @Get('orders') @Auth()
  mine(@CurrentUser() user: AuthUser) { return this.services.mine(user.id); }

  @Post('orders/:id/refresh') @Auth()
  refresh(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.services.refresh(id, user.id); }

  @Get('admin/orders') @Auth(Role.ADMIN, Role.EDITOR)
  allOrders() { return this.services.all(); }

  @Post('admin/orders/:id/confirm') @Auth(Role.ADMIN, Role.EDITOR)
  confirm(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ConfirmPaymentDto) { return this.services.confirmAndSend(id, dto); }

  @Post('admin/orders/:id/decline') @Auth(Role.ADMIN, Role.EDITOR)
  decline(@Param('id', ParseUUIDPipe) id: string) { return this.services.decline(id); }
}
