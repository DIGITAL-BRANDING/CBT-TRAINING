import { Body, Controller, Get, Module, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthWithPermissions, PERMISSIONS } from '../common/permissions';
import { PricingDto } from './pricing.dto';
import { PricingService } from './pricing.service';

@ApiTags('pricing')
@Controller('pricing')
class PricingController {
  constructor(private readonly pricing: PricingService) {}

  /** Students see the final price before paying, so the airtime fee and commission are public. */
  @Get()
  async publicPricing() {
    const { airtimePercent, lessonCommissionPercent } = await this.pricing.get();
    return { airtimePercent, lessonCommissionPercent };
  }

  @Get('admin') @AuthWithPermissions([PERMISSIONS.PRICING_MANAGE], Role.ADMIN)
  all() { return this.pricing.get(); }

  @Put('admin') @AuthWithPermissions([PERMISSIONS.PRICING_MANAGE], Role.ADMIN)
  save(@Body() dto: PricingDto) { return this.pricing.save(dto); }
}

@Module({ controllers: [PricingController], providers: [PricingService], exports: [PricingService] })
export class PricingModule {}
