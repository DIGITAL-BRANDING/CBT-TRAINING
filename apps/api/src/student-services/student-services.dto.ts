import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';
import { JAMB_SERVICES, NETWORKS } from './ktech.service';

export class CreateServiceOrderDto {
  @IsUUID() clientRequestId: string;
  @IsIn(['AIRTIME', 'DATA', 'JAMB', 'PIN']) kind: 'AIRTIME' | 'DATA' | 'JAMB' | 'PIN';
  @IsOptional() @IsIn(NETWORKS) network?: typeof NETWORKS[number];
  @IsOptional() @IsString() @Matches(/^0[789][0-9]{9}$/) phone?: string;
  @IsOptional() @IsInt() @Min(50) @Max(500000) amount?: number;
  @IsOptional() @IsString() @Length(1, 100) planId?: string;
  @IsOptional() @IsIn(JAMB_SERVICES) service?: typeof JAMB_SERVICES[number];
  @IsOptional() @IsString() @Matches(/^[A-Za-z0-9-]{6,30}$/) registrationNumber?: string;
  @IsOptional() @IsString() @Length(3, 120) candidateFullName?: string;
  @IsOptional() @IsInt() @Min(1990) @Max(2100) examYear?: number;
  @IsOptional() @IsIn(['WAEC', 'NECO', 'NABTEB', 'NBAIS']) examType?: 'WAEC' | 'NECO' | 'NABTEB' | 'NBAIS';
  @IsOptional() @IsInt() @Min(1) @Max(10) quantity?: number;
}

export class ConfirmPaymentDto {
  @IsString() @Length(3, 100) paymentReference: string;
  @IsInt() @Min(1) @Max(1000000000) paidAmountKobo: number;
}
