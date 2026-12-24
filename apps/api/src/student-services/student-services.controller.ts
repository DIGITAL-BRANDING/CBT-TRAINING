import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { AuthWithPermissions, PERMISSIONS } from '../common/permissions';
import { CreateServiceOrderDto } from './student-services.dto';
import { KtechService, NETWORKS } from './ktech.service';
import { StudentServicesService } from './student-services.service';

/** Students see what they paid, not what the supplier charged the platform. */
function forStudent<T extends { details: unknown }>(order: T) {
  const { supplierPrice, supplierUnitPrice, ...details } = (order.details || {}) as Record<string, unknown>;
  return { ...order, details };
}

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
    return { plans: await this.services.plans(normalized as typeof NETWORKS[number]) };
  }

  @Get('result-pins/prices')
  async resultPinPrices() { return { prices: await this.services.pinPrices() }; }

  @Post('orders') @Auth()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateServiceOrderDto) {
    return this.services.create(user.id, dto).then(forStudent);
  }

  @Get('orders') @Auth()
  mine(@CurrentUser() user: AuthUser) { return this.services.mine(user.id).then(orders => orders.map(forStudent)); }

  @Post('orders/:id/refresh') @Auth()
  refresh(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.services.refresh(id, user.id).then(forStudent); }

  @Post('orders/:id/retry') @Auth()
  retry(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.services.retry(id, user.id).then(forStudent); }

  @Get('admin/orders') @AuthWithPermissions([PERMISSIONS.SERVICES_READ], Role.ADMIN, Role.EDITOR)
  allOrders() { return this.services.all(); }

}
