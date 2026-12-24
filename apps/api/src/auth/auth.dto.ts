import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export type PublicSignupRole = 'STUDENT' | 'TEACHER' | 'AGENT' | 'GUARDIAN';

export class RegisterDto {
  @IsString() @MinLength(2) @MaxLength(80)
  name: string;

  @IsOptional() @IsEmail()
  email?: string;

  /** Nigerian numbers may be typed as 0803... or +234803... */
  @IsOptional() @Matches(/^\+?[0-9\s()-]{10,18}$/, { message: 'phone is not valid' })
  phone?: string;

  @IsString() @MinLength(8) @MaxLength(72)
  password: string;

  /** Public account type. Staff roles cannot be created through registration. */
  @IsOptional() @IsIn(['STUDENT', 'TEACHER', 'AGENT', 'GUARDIAN'])
  role?: PublicSignupRole;
}

export class LoginDto {
  /** Email or phone number */
  @IsString() @MaxLength(120)
  identifier: string;

  @IsString() @MaxLength(72)
  password: string;
}

export class UpdateProfileDto {
  @IsEmail() @MaxLength(254) email: string;
  @Matches(/^\+?[0-9\s()-]{10,18}$/, { message: 'phone is not valid' }) phone: string;
}

export class RefreshTokenDto {
  @IsString() @MinLength(32) @MaxLength(256)
  refreshToken: string;
}

export class LogoutDto {
  @IsOptional() @IsString() @MaxLength(256)
  refreshToken?: string;
}

export class ContactVerificationRequestDto {
  @IsIn(['EMAIL', 'PHONE'])
  channel: 'EMAIL' | 'PHONE';
}

export class ContactVerificationConfirmDto {
  @IsIn(['EMAIL', 'PHONE'])
  channel: 'EMAIL' | 'PHONE';

  @IsString() @Matches(/^\d{6}$/)
  code: string;
}

export class ChangePasswordDto {
  @IsString() @MinLength(8) @MaxLength(72)
  currentPassword: string;

  @IsString() @MinLength(8) @MaxLength(72)
  newPassword: string;
}
