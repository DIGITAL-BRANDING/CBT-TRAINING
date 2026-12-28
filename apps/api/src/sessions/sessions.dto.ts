import { SessionMode } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsOptional,
  IsObject, IsString, IsUUID, Matches, Max, Min, ValidateNested,
} from 'class-validator';

export class StartSessionDto {
  /** JAMB | WAEC | NECO */
  @IsString() exam: string;

  /** Subject codes, e.g. ["ENG","MTH","PHY","CHM"] */
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(9) @IsString({ each: true })
  subjects: string[];

  @IsEnum(SessionMode) mode: SessionMode;

  /** Optional past-question year. Practice sessions can be restricted to one year. */
  @IsOptional() @IsInt() @Min(1978) @Max(2100) year?: number;

  /** Optional year overrides for individual subjects. */
  @IsOptional() @IsObject() questionYears?: Record<string, number>;

  /** Questions per subject (the exam's fixed counts, such as JAMB English = 60, still apply). */
  @IsOptional() @IsInt() @Min(1) @Max(100) perSubject?: number;

  /** Optional practice question count per subject, e.g. { ENG: 60, MTH: 40 }. */
  @IsOptional() @IsObject() questionCounts?: Record<string, number>;

  /** Override the exam's default duration (handy for short practice sessions). */
  @IsOptional() @IsInt() @Min(1) @Max(240) durationMinutes?: number;

  /** Randomize the sampled question order (enabled by default). */
  @IsOptional() @IsBoolean() shuffleQuestions?: boolean;

  /** Randomize A-E option display order while keeping each option's label and answer key intact. */
  @IsOptional() @IsBoolean() shuffleOptions?: boolean;
}

export class AnswerItemDto {
  @IsUUID() questionId: string;

  /** A-E, or null to clear the answer. Omit to leave the answer unchanged. */
  @IsOptional() @Matches(/^[A-E]$/) optionLabel?: string | null;

  @IsOptional() @IsBoolean() flagged?: boolean;

  @IsOptional() @IsInt() @Min(0) timeSpentMs?: number;

  /** When the student made this change on the device (ISO 8601). Latest timestamp wins. */
  @IsDateString() clientUpdatedAt: string;
}

export class SyncAnswersDto {
  @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => AnswerItemDto)
  answers: AnswerItemDto[];
}

export class SubmitDto {
  /** Optional last batch of answers, so an offline device can sync and submit in one request. */
  @IsOptional() @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => AnswerItemDto)
  answers?: AnswerItemDto[];
}
