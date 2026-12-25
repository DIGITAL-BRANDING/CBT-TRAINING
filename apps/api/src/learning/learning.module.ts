import {
  Body, Controller, Delete, Get, Header, Module, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { PricingModule } from '../pricing/pricing.module';
import { AssistService } from './assist.service';
import {
  AssistRequestDto, AssistServiceDto, AssistUpdateDto, BookDto, LessonActionDto, LessonRequestDto, NewsDto,
  ResolveDisputeDto, TeacherAssessmentDto, TeacherProfileDto, TeacherReviewDto,
} from './dto';
import { MAX_UPLOAD_BYTES, Upload } from './files';
import { LibraryService } from './library.service';
import { NewsService } from './news.service';
import { TeachersService } from './teachers.service';

const upload = () => UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }));
const UploadLimit = () => Throttle({ default: { limit: 20, ttl: 60_000 } });
const STAFF = [Role.ADMIN, Role.EDITOR] as const;

@ApiTags('student help')
@Controller('assist')
class AssistController {
  constructor(private readonly assist: AssistService) {}
  @Get('services') services() { return this.assist.services(); }
  @Get('requests') @Auth() mine(@CurrentUser() u: AuthUser) { return this.assist.mine(u.id); }
  @Post('requests') @Auth() create(@CurrentUser() u: AuthUser, @Body() dto: AssistRequestDto) { return this.assist.create(u.id, dto); }
  @Get('requests/:id/file') @Auth()
  file(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.assist.download(id, u); }

  @Get('admin/services') @Auth(...STAFF) allServices() { return this.assist.services(true); }
  @Post('admin/services') @Auth(Role.ADMIN) addService(@Body() dto: AssistServiceDto) { return this.assist.saveService(dto); }
  @Put('admin/services/:id') @Auth(Role.ADMIN)
  editService(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssistServiceDto) { return this.assist.saveService(dto, id); }
  @Get('admin/requests') @Auth(...STAFF) all() { return this.assist.all(); }
  @Patch('admin/requests/:id') @Auth(...STAFF)
  update(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() dto: AssistUpdateDto) { return this.assist.update(id, u.id, dto); }
  @Post('admin/requests/:id/file') @Auth(...STAFF) @upload() @UploadLimit() @ApiConsumes('multipart/form-data')
  attach(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @UploadedFile() file?: Upload) { return this.assist.attach(id, u.id, file); }
}

@ApiTags('teachers')
@Controller('teachers')
class TeachersController {
  constructor(private readonly teachers: TeachersService) {}
  @Get() list(@Query('subject') subject?: string, @Query('state') state?: string) {
    return this.teachers.list({ subject: typeof subject === 'string' ? subject : undefined, state: typeof state === 'string' ? state : undefined });
  }
  @Get('me') @Auth() me(@CurrentUser() u: AuthUser) { return this.teachers.mine(u.id); }
  @Put('me') @Auth() save(@CurrentUser() u: AuthUser, @Body() dto: TeacherProfileDto) { return this.teachers.save(u.id, dto); }
  @Get('assessments') @Auth(Role.TEACHER) assessments(@CurrentUser() u: AuthUser) { return this.teachers.assessmentHistory(u.id); }
  @Post('assessments') @Auth(Role.TEACHER) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  submitAssessment(@CurrentUser() u: AuthUser, @Body() dto: TeacherAssessmentDto) { return this.teachers.submitAssessment(u.id, dto); }
  @Post('me/document') @Auth() @upload() @UploadLimit() @ApiConsumes('multipart/form-data')
  document(@CurrentUser() u: AuthUser, @UploadedFile() file?: Upload) { return this.teachers.uploadDocument(u.id, file); }

  @Get('lessons') @Auth() lessons(@CurrentUser() u: AuthUser) { return this.teachers.requests(u.id); }
  @Post('lessons') @Auth() @Throttle({ default: { limit: 10, ttl: 60_000 } })
  request(@CurrentUser() u: AuthUser, @Body() dto: LessonRequestDto) { return this.teachers.request(u.id, dto); }
  @Post('lessons/:id') @Auth()
  act(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() dto: LessonActionDto) { return this.teachers.act(id, u.id, dto); }

  // Approving teachers and settling disputes involve identity documents and money: administrators only.
  @Get('admin') @Auth(Role.ADMIN) adminList() { return this.teachers.adminList(); }
  @Get('admin/lessons') @Auth(Role.ADMIN) adminLessons() { return this.teachers.adminRequests(); }
  @Post('admin/lessons/:id') @Auth(Role.ADMIN)
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveDisputeDto) { return this.teachers.resolve(id, dto.outcome); }
  @Get('admin/:id/document') @Auth(Role.ADMIN) adminDocument(@Param('id', ParseUUIDPipe) id: string) { return this.teachers.document(id); }
  @Patch('admin/:id') @Auth(Role.ADMIN)
  review(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TeacherReviewDto) { return this.teachers.review(id, dto); }
}

@ApiTags('library')
@Controller('library')
class LibraryController {
  constructor(private readonly library: LibraryService) {}
  @Get('books') list() { return this.library.list(); }
  @Get('mine') @Auth() mine(@CurrentUser() u: AuthUser) { return this.library.mine(u.id); }
  // Covers are public images, and the web app may be served from a different origin than the API.
  @Get('books/:id/cover') @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  cover(@Param('id', ParseUUIDPipe) id: string) { return this.library.cover(id); }
  @Get('books/:id/read') @Auth() read(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.library.read(id, u); }
  @Get('books/:id/file') @Auth() file(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.library.download(id, u); }
  @Post('books/:id/buy') @Auth() buy(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.library.buy(id, u.id); }

  @Get('admin/books') @Auth(...STAFF) all() { return this.library.list(true); }
  @Get('admin/books/:id') @Auth(...STAFF) detail(@Param('id', ParseUUIDPipe) id: string) { return this.library.detail(id); }
  @Post('admin/books') @Auth(...STAFF) add(@Body() dto: BookDto) { return this.library.save(dto); }
  @Put('admin/books/:id') @Auth(...STAFF) edit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BookDto) { return this.library.save(dto, id); }
  @Post('admin/books/:id/file') @Auth(...STAFF) @upload() @UploadLimit() @ApiConsumes('multipart/form-data')
  uploadFile(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @UploadedFile() file?: Upload) { return this.library.upload(id, u.id, 'file', file); }
  @Post('admin/books/:id/cover') @Auth(...STAFF) @upload() @UploadLimit() @ApiConsumes('multipart/form-data')
  uploadCover(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @UploadedFile() file?: Upload) { return this.library.upload(id, u.id, 'cover', file); }
}

@ApiTags('education news')
@Controller('news')
class NewsController {
  constructor(private readonly news: NewsService) {}
  @Get() list(@Query('category') category?: string) { return this.news.list(category); }
  @Get('admin') @Auth(...STAFF) all() { return this.news.adminList(); }
  @Post('admin') @Auth(...STAFF) add(@Body() dto: NewsDto) { return this.news.save(dto); }
  @Put('admin/:id') @Auth(...STAFF) edit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: NewsDto) { return this.news.save(dto, id); }
  @Delete('admin/:id') @Auth(...STAFF) remove(@Param('id', ParseUUIDPipe) id: string) { return this.news.remove(id); }
}

@Module({
  imports: [PricingModule],
  controllers: [AssistController, TeachersController, LibraryController, NewsController],
  providers: [AssistService, TeachersService, LibraryService, NewsService],
  exports: [AssistService, TeachersService],
})
export class LearningModule {}
