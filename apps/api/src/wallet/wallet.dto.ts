import { IsInt, IsString, Length, Matches, Max, Min } from 'class-validator';

export class FundWalletDto {
  @IsInt() @Min(100) @Max(10000000) amountNaira: number;
}

export class WalletPayoutDto {
  @IsInt() @Min(10000) @Max(100000000) amountKobo: number;
  @IsString() @Length(3, 12) @Matches(/^[A-Za-z0-9_-]+$/) bankCode: string;
  @IsString() @Matches(/^\d{10}$/) accountNumber: string;
  @IsString() @Length(3, 100) accountName: string;
}
