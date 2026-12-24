import { Module } from '@nestjs/common';
import { ImportModule } from '../import/import.module';
import { AlocController } from './aloc.controller';
import { AlocService } from './aloc.service';
@Module({ imports: [ImportModule], controllers: [AlocController], providers: [AlocService], exports: [AlocService] })
export class AlocModule {}
