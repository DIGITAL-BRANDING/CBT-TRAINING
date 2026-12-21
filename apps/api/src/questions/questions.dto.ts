import { Difficulty, QuestionStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';

export class QueryQuestionsDto {
  /** JAMB | WAEC | NECO */
  @IsOptional() @IsString() exam?: string;
  /** Subject code, e.g. MTH */
  @IsOptional() @IsString() subject?: string;
  @IsOptional() @IsUUID() topicId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1978) @Max(2100) year?: number;
  @IsOptional() @IsEnum(Difficulty) difficulty?: Difficulty;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number = 20;
}

export class CheckAnswerDto {
  @Matches(/^[A-E]$/) label: string;
}

export class SetStatusDto {
  @IsEnum(QuestionStatus) status: QuestionStatus;
}
