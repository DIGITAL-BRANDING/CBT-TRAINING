import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { AuthWithPermissions, PERMISSIONS } from '../common/permissions';
import { CreateServiceOrderDto } from './student-services.dto';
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
    return { plans: await this.services.plans(normalized as typeof NETWORKS[number]) };
  }

  @Get('result-pins/prices')
  async resultPinPrices() { return { prices: await this.services.pinPrices() }; }

  @Get('jamb-services/prices')
  async jambServicePrices() { return { services: await this.services.jambServices() }; }

  @Get('identity-services')
  identityServices() { return this.services.identityServices(); }

  @Post('orders') @Auth()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateServiceOrderDto) {
    return this.services.create(user.id, dto).then(order => this.services.forStudent(order));
  }

  @Get('orders') @Auth()
  mine(@CurrentUser() user: AuthUser) { return this.services.mine(user.id).then(orders => orders.map(order => this.services.forStudent(order))); }

  @Post('orders/:id/refresh') @Auth()
  refresh(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.services.refresh(id, user.id).then(order => this.services.forStudent(order)); }

  @Get('orders/:id/verification-slip') @Auth() @Header('Cache-Control', 'private, no-store')
  async verificationSlip(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const slip = await this.services.verificationSlipDownload(id, user.id);
    return new StreamableFile(slip.buffer, { type: 'application/pdf', disposition: `attachment; filename="${slip.filename}"` });
  }

  @Post('orders/:id/retry') @Auth()
  retry(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.services.retry(id, user.id).then(order => this.services.forStudent(order)); }

  @Get('admin/orders') @AuthWithPermissions([PERMISSIONS.SERVICES_READ], Role.ADMIN, Role.EDITOR)
  allOrders() { return this.services.all(); }

}
