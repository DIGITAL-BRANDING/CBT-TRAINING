import { IsNumber, Max, Min } from 'class-validator';

export class PricingDto {
  @IsNumber() @Min(0) @Max(20) airtimePercent: number;
  @IsNumber() @Min(0) @Max(50) dataPercent: number;
  @IsNumber() @Min(0) @Max(5000) dataFlatNaira: number;
  @IsNumber() @Min(0) @Max(5000) pinFlatNaira: number;
  @IsNumber() @Min(0) @Max(50) lessonCommissionPercent: number;
}
