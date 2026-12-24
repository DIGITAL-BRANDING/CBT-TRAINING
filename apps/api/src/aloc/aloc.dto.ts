import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const ALOC_EXAMS = ['jamb', 'waec', 'neco'] as const;
export type AlocExam = typeof ALOC_EXAMS[number];

export class AlocQuestionsDto {
  @IsOptional() @IsString() @MaxLength(100)
  subject?: string;
  @IsOptional() @IsIn(ALOC_EXAMS)
  examType?: AlocExam;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1990) @Max(2030)
  year?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(15)
  limit?: number = 15;
  @IsOptional() @IsString() @MaxLength(500)
  cursor?: string;
  @IsOptional() @IsIn(['historical', 'synthetic', 'all'])
  contentSource?: 'historical' | 'synthetic' | 'all' = 'historical';
}

export class AlocImportDto extends AlocQuestionsDto {
  @IsOptional() @Transform(({ value }) => value === true || value === 'true' || value === '1') @IsBoolean()
  commit?: boolean = false;
  @IsOptional() @Transform(({ value }) => value === true || value === 'true' || value === '1') @IsBoolean()
  publish?: boolean = false;
  @IsOptional() @Transform(({ value }) => value === true || value === 'true' || value === '1') @IsBoolean()
  strict?: boolean = true;
}
