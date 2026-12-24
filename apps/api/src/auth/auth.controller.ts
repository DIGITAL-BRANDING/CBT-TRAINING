import { Body, Controller, Get, Patch, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Auth, AuthUser, CurrentUser } from '../common/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto, ContactVerificationConfirmDto, ContactVerificationRequestDto, LoginDto, LogoutDto, RefreshTokenDto,
  RegisterDto, UpdateProfileDto,
} from './auth.dto';

function requestMeta(req: Request) {
  return { ipAddress: req.ip, userAgent: req.get('user-agent') || undefined };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private prisma: PrismaService) {}

  @Post('register') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.auth.register(dto, requestMeta(req));
  }

  @Post('login') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, requestMeta(req));
  }

  @Post('refresh') @Throttle({ default: { limit: 20, ttl: 60_000 } })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.auth.refresh(dto.refreshToken, requestMeta(req));
  }

  @Post('logout') @Auth()
  logout(@CurrentUser() user: AuthUser, @Body() dto: LogoutDto, @Req() req: Request) {
    return this.auth.logout(user.id, dto.refreshToken, requestMeta(req));
  }

  @Get('me') @Auth()
  me(@CurrentUser() user: AuthUser) {
    return this.prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, name: true, email: true, phone: true, role: true, emailVerifiedAt: true, phoneVerifiedAt: true },
    });
  }

  @Patch('profile') @Auth()
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto, @Req() req: Request) {
    return this.auth.updateProfile(user.id, dto, requestMeta(req));
  }

  @Post('verification/request') @Auth() @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestVerification(@CurrentUser() user: AuthUser, @Body() dto: ContactVerificationRequestDto, @Req() req: Request) {
    return this.auth.requestVerification(user.id, dto, requestMeta(req));
  }

  @Post('verification/confirm') @Auth() @Throttle({ default: { limit: 10, ttl: 60_000 } })
  confirmVerification(@CurrentUser() user: AuthUser, @Body() dto: ContactVerificationConfirmDto, @Req() req: Request) {
    return this.auth.confirmVerification(user.id, dto, requestMeta(req));
  }

  @Post('password/change') @Auth() @Throttle({ default: { limit: 5, ttl: 60_000 } })
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto, @Req() req: Request) {
    return this.auth.changePassword(user.id, dto, requestMeta(req));
  }
}
