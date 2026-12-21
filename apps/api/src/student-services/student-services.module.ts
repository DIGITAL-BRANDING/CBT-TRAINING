import { Module } from '@nestjs/common';
import { KtechService } from './ktech.service';
import { StudentServicesController } from './student-services.controller';
import { StudentServicesService } from './student-services.service';

@Module({ controllers: [StudentServicesController], providers: [KtechService, StudentServicesService] })
export class StudentServicesModule {}
