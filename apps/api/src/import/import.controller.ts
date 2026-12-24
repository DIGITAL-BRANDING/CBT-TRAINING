import { Controller, Get, Header, Post, Query, BadRequestException, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/auth.decorators';
import { AuthWithPermissions, PERMISSIONS } from '../common/permissions';
import { ImportQueryDto } from './import-query.dto';
import { ImportService } from './import.service';
import { TEMPLATE_CSV } from './import.template';

@ApiTags('admin')
@Controller('admin/import')
export class ImportController {
  constructor(private svc: ImportService) {}

  @Get('template') @AuthWithPermissions([PERMISSIONS.QUESTIONS_IMPORT], Role.ADMIN, Role.EDITOR)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="kindness-cbt-questions-template.csv"')
  template() {
    return TEMPLATE_CSV;
  }

  /** Bulk-import questions from .csv or .xlsx. Dry run by default. */
  @Post('questions') @AuthWithPermissions([PERMISSIONS.QUESTIONS_IMPORT], Role.ADMIN, Role.EDITOR)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  questions(@UploadedFile() file: Express.Multer.File, @Query() q: ImportQueryDto, @CurrentUser() user: AuthUser) {
    if (!file) throw new BadRequestException('Attach a file in the "file" form field');
    return this.svc.importQuestions(file, user.id, { commit: !!q.commit, publish: !!q.publish, strict: !!q.strict });
  }
}
