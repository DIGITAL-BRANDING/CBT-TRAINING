import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

const bool = ({ value }: { value: unknown }) => value === true || value === 'true' || value === '1';

export class ImportQueryDto {
  /** false (default) = dry run: validate and report only, write nothing. */
  @IsOptional() @Transform(bool) @IsBoolean() commit?: boolean = false;
  /** true = new/updated questions go live as PUBLISHED; default keeps them as DRAFT for review. */
  @IsOptional() @Transform(bool) @IsBoolean() publish?: boolean = false;
  /** true = if any row is invalid, write nothing (all or nothing). */
  @IsOptional() @Transform(bool) @IsBoolean() strict?: boolean = false;
}
