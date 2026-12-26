import { timingSafeEqual } from 'node:crypto';
import {
  Body, Controller, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Query,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { EducationNewsDraftDto, EducationNewsEditDto, EducationNewsIntakeDto } from './dto';
import { NewsService } from './news.service';

const STAFF = [Role.ADMIN, Role.EDITOR] as const;

@ApiTags('education news')
@Controller('news')
export class NewsController {
  constructor(private readonly news: NewsService) {}

  @Get() list(@Query('category') category?: string, @Query('search') search?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.news.list(category, search, page, limit);
  }

  /** Curated/official announcements may be posted by an upstream system using a dedicated secret. */
  @Post('intake') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiHeader({ name: 'x-news-ingest-token', required: true, description: 'Dedicated NEWS_INGEST_TOKEN; never use a student or staff password.' })
  intake(@Headers('x-news-ingest-token') supplied: string | undefined, @Body() dto: EducationNewsIntakeDto) {
    const expected = process.env.NEWS_INGEST_TOKEN;
    if (!expected || expected.length < 32) throw new ServiceUnavailableException('News intake needs a NEWS_INGEST_TOKEN with at least 32 characters.');
    const actualBytes = Buffer.from(supplied || '');
    const expectedBytes = Buffer.from(expected);
    if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) {
      throw new UnauthorizedException('News intake authentication failed.');
    }
    return this.news.intake(dto);
  }
}

@ApiTags('education news · staff')
@Controller('admin/news')
@Auth(...STAFF)
export class AdminNewsController {
  constructor(private readonly news: NewsService) {}

  @Get() list(@Query('status') status?: string, @Query('category') category?: string, @Query('search') search?: string) {
    return this.news.adminList({ status, category, search });
  }

  @Post() create(@CurrentUser() user: AuthUser, @Body() dto: EducationNewsDraftDto) {
    return this.news.createDraft(user.id, dto);
  }

  @Patch(':id') edit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Body() dto: EducationNewsEditDto) {
    return this.news.editDraft(id, user.id, dto);
  }

  @Post(':id/publish') publish(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.news.publish(id, user.id);
  }

  @Post(':id/archive') archive(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.news.archive(id, user.id);
  }

  @Post(':id/reject') reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.news.reject(id, user.id);
  }
}
