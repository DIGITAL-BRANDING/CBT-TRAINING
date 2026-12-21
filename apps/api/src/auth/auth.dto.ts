import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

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
