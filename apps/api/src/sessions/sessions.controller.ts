import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { StartSessionDto, SubmitDto, SyncAnswersDto } from './sessions.dto';
import { SessionsService } from './sessions.service';

@ApiTags('sessions')
@Auth()
@Controller('sessions')
export class SessionsController {
  constructor(private svc: SessionsService) {}

  @Post()
  start(@CurrentUser() u: AuthUser, @Body() dto: StartSessionDto) {
    return this.svc.start(u.id, dto);
  }

  /** Creates a locally usable practice pack without opening a server exam session. */
  @Post('offline-pack')
  offlinePack(@Body() dto: StartSessionDto) {
    return this.svc.offlinePack(dto);
  }

  @Get()
  history(@CurrentUser() u: AuthUser) {
    return this.svc.history(u.id);
  }

  @Get(':id')
  resume(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.resume(u.id, id);
  }

  /** A device may cache the exact session questions and answer key for an offline finish. */
  @Get(':id/offline-pack') @Header('Cache-Control', 'private, no-store')
  offlineSessionPack(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.offlineSessionPack(u.id, id);
  }

  @Put(':id/answers')
  sync(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SyncAnswersDto) {
    return this.svc.syncAnswers(u.id, id, dto.answers);
  }

  @Post(':id/submit') @HttpCode(200)
  submit(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitDto) {
    return this.svc.submit(u.id, id, dto);
  }

  @Get(':id/result')
  result(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.result(u.id, id);
  }
}
