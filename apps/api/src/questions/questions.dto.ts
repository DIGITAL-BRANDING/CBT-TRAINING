import { Difficulty, QuestionStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';

export const STUDY_AREAS = ['SCIENCE', 'ARTS', 'COMMERCE', 'TECHNICAL', 'VOCATIONAL', 'OTHER'] as const;
export type StudyArea = typeof STUDY_AREAS[number];

export class QueryQuestionsDto {
  /** JAMB | WAEC | NECO */
  @IsOptional() @IsString() exam?: string;
  /** Subject code, e.g. MTH */
  @IsOptional() @IsString() subject?: string;
  /** Includes general subjects alongside the selected study area. */
  @IsOptional() @IsIn(STUDY_AREAS) area?: StudyArea;
  @IsOptional() @IsUUID() topicId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1978) @Max(2100) year?: number;
  @IsOptional() @IsEnum(Difficulty) difficulty?: Difficulty;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number = 20;
}

export class QueryQuestionYearsDto {
  @IsOptional() @IsString() exam?: string;
  @IsOptional() @IsString() subject?: string;
  @IsOptional() @IsIn(STUDY_AREAS) area?: StudyArea;
}

export class CheckAnswerDto {
  @Matches(/^[A-E]$/) label: string;
}

export class SetStatusDto {
  @IsEnum(QuestionStatus) status: QuestionStatus;
}
