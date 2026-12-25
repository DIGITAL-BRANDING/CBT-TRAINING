import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';
import { IDENTITY_SERVICE_CODES, IdentityServiceCode, JAMB_SERVICES, NETWORKS } from './ktech.service';

export class CreateServiceOrderDto {
  @IsUUID() clientRequestId: string;
  @IsIn(['AIRTIME', 'DATA', 'JAMB', 'PIN', 'IDENTITY']) kind: 'AIRTIME' | 'DATA' | 'JAMB' | 'PIN' | 'IDENTITY';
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
  @IsOptional() @IsIn(IDENTITY_SERVICE_CODES) identityService?: IdentityServiceCode;
  @IsOptional() @IsString() @Matches(/^[0-9]{11}$/) nin?: string;
  @IsOptional() @IsString() @Matches(/^0[789][0-9]{9}$/) identityPhone?: string;
  @IsOptional() @IsString() @Matches(/^[0-9]{11}$/) bvn?: string;
  @IsOptional() @IsString() @Length(2, 80) firstName?: string;
  @IsOptional() @IsString() @Length(2, 80) lastName?: string;
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) dob?: string;
  @IsOptional() @IsIn(['MALE', 'FEMALE']) gender?: 'MALE' | 'FEMALE';
}

export class ConfirmPaymentDto {
  @IsString() @Length(3, 100) paymentReference: string;
  @IsInt() @Min(1) @Max(1000000000) paidAmountKobo: number;
}
