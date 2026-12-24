import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Auth } from '../common/auth.decorators';
import { AuthWithPermissions, PERMISSIONS } from '../common/permissions';
import { CheckAnswerDto, QueryQuestionYearsDto, QueryQuestionsDto, SetStatusDto } from './questions.dto';
import { QuestionsService } from './questions.service';

@ApiTags('questions')
@Controller()
export class QuestionsController {
  constructor(private svc: QuestionsService) {}

  @Get('questions') @Auth()
  list(@Query() q: QueryQuestionsDto) {
    return this.svc.list(q);
  }

  @Get('questions/years') @Auth()
  years(@Query() q: QueryQuestionYearsDto) {
    return this.svc.years(q);
  }

  @Post('questions/:id/check') @Auth()
  check(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CheckAnswerDto) {
    return this.svc.check(id, dto.label);
  }

  /** Editors review imported DRAFT questions and publish them. */
  @Patch('admin/questions/:id/status') @AuthWithPermissions([PERMISSIONS.QUESTIONS_PUBLISH], Role.ADMIN, Role.EDITOR)
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetStatusDto) {
    return this.svc.setStatus(id, dto.status);
  }
}
