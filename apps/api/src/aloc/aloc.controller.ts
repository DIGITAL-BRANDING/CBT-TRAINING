import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/auth.decorators';
import { AuthWithPermissions, PERMISSIONS } from '../common/permissions';
import { AlocImportDto, AlocQuestionsDto } from './aloc.dto';
import { AlocService } from './aloc.service';

@ApiTags('ALOC content')
@Controller('admin/aloc')
export class AlocController {
  constructor(private readonly aloc: AlocService) {}
  @Get('questions') @AuthWithPermissions([PERMISSIONS.QUESTIONS_IMPORT], Role.ADMIN, Role.EDITOR)
  preview(@Query() query: AlocQuestionsDto) { return this.aloc.preview(query); }
  @Post('import') @AuthWithPermissions([PERMISSIONS.QUESTIONS_IMPORT], Role.ADMIN, Role.EDITOR)
  import(@CurrentUser() user: AuthUser, @Body() dto: AlocImportDto) { return this.aloc.importPage(user.id, dto); }
}
