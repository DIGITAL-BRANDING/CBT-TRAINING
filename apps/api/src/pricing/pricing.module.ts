import { Body, Controller, Get, Module, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Auth } from '../common/auth.decorators';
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

  @Get('admin') @Auth(Role.ADMIN)
  all() { return this.pricing.get(); }

  @Put('admin') @Auth(Role.ADMIN)
  save(@Body() dto: PricingDto) { return this.pricing.save(dto); }
}

@Module({ controllers: [PricingController], providers: [PricingService], exports: [PricingService] })
export class PricingModule {}
