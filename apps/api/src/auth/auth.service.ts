import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, Role, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { normalizePhone } from '../common/phone';
import { AuditService } from '../common/permissions';
import { ChangePasswordDto, ContactVerificationConfirmDto, ContactVerificationRequestDto, LoginDto, RegisterDto, UpdateProfileDto } from './auth.dto';

const REFRESH_DAYS = 30;
const VERIFICATION_MINUTES = 15;

type RequestMeta = { ipAddress?: string; userAgent?: string };

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function newToken() {
  return randomBytes(48).toString('base64url');
}

function expiry(days: number) {
  return new Date(Date.now() + days * 24 * 3600 * 1000);
}

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService, private audit: AuditService) {}

  async register(dto: RegisterDto, meta: RequestMeta = {}) {
    if (!dto.email && !dto.phone) throw new BadRequestException('Provide an email or a phone number');
    const email = dto.email?.trim().toLowerCase();
    const phone = dto.phone ? normalizePhone(dto.phone) : undefined;

    const or = [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])];
    if (await this.prisma.user.findFirst({ where: { OR: or } })) {
      throw new ConflictException('An account with these details already exists');
    }
    const user = await this.prisma.user.create({
      data: { name: dto.name.trim(), email, phone, role: (dto.role || 'STUDENT') as Role, passwordHash: await bcrypt.hash(dto.password, 12) },
    });
    return this.issue(user, meta, 'AUTH_REGISTER');
  }

  async login(dto: LoginDto, meta: RequestMeta = {}) {
    const id = dto.identifier.trim();
    const user = await this.prisma.user.findUnique({
      where: id.includes('@') ? { email: id.toLowerCase() } : { phone: normalizePhone(id) },
    });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      void this.audit.record({ action: 'AUTH_LOGIN_FAILED', entityType: 'Auth', metadata: { method: id.includes('@') ? 'email' : 'phone' }, ...meta });
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.issue(user, meta, 'AUTH_LOGIN');
  }

  async refresh(refreshToken: string, meta: RequestMeta = {}) {
    const tokenHash = hashToken(refreshToken);
    const current = await this.prisma.refreshSession.findUnique({ where: { tokenHash }, include: { user: true } });
    if (!current || current.revokedAt || current.expiresAt <= new Date()) throw new UnauthorizedException('Refresh session has expired. Sign in again.');

    const nextToken = newToken();
    const nextExpiry = expiry(REFRESH_DAYS);
    await this.prisma.$transaction(async tx => {
      const revoked = await tx.refreshSession.updateMany({ where: { id: current.id, revokedAt: null, expiresAt: { gt: new Date() } }, data: { revokedAt: new Date(), lastUsedAt: new Date() } });
      if (!revoked.count) throw new UnauthorizedException('Refresh session has already been used. Sign in again.');
      await tx.refreshSession.create({ data: {
        userId: current.userId, tokenHash: hashToken(nextToken), expiresAt: nextExpiry,
        userAgent: meta.userAgent?.slice(0, 500), ipAddress: meta.ipAddress,
      } });
    });
    void this.audit.record({ actorId: current.userId, action: 'AUTH_REFRESH', entityType: 'RefreshSession', entityId: current.id, ...meta });
    return { accessToken: this.jwt.sign({ sub: current.user.id, role: current.user.role }), refreshToken: nextToken, user: this.publicUser(current.user) };
  }

  async logout(userId: string, refreshToken?: string, meta: RequestMeta = {}) {
    const where = refreshToken
      ? { userId, tokenHash: hashToken(refreshToken), revokedAt: null }
      : { userId, revokedAt: null };
    await this.prisma.refreshSession.updateMany({ where, data: { revokedAt: new Date(), lastUsedAt: new Date() } });
    void this.audit.record({ actorId: userId, action: 'AUTH_LOGOUT', entityType: 'RefreshSession', ...meta });
    return { loggedOut: true };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto, meta: RequestMeta = {}) {
    const email = dto.email.trim().toLowerCase();
    const phone = normalizePhone(dto.phone);
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, phone: true } });
    try {
      const updated = await this.prisma.user.update({ where: { id: userId }, data: {
        email, phone,
        ...(current.email !== email ? { emailVerifiedAt: null } : {}),
        ...(current.phone !== phone ? { phoneVerifiedAt: null } : {}),
      }, select: { id: true, name: true, email: true, phone: true, role: true, emailVerifiedAt: true, phoneVerifiedAt: true } });
      void this.audit.record({ actorId: userId, action: 'PROFILE_UPDATED', entityType: 'User', entityId: userId, ...meta });
      return updated;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This email address or phone number is already linked to another account.');
      }
      throw error;
    }
  }

  async requestVerification(userId: string, dto: ContactVerificationRequestDto, meta: RequestMeta = {}) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, phone: true, emailVerifiedAt: true, phoneVerifiedAt: true } });
    const destination = dto.channel === 'EMAIL' ? user.email : user.phone;
    const alreadyVerified = dto.channel === 'EMAIL' ? user.emailVerifiedAt : user.phoneVerifiedAt;
    if (!destination) throw new BadRequestException(`Add a ${dto.channel === 'EMAIL' ? 'email address' : 'phone number'} first.`);
    if (alreadyVerified) return { verified: true, channel: dto.channel };

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + VERIFICATION_MINUTES * 60_000);
    await this.prisma.$transaction(async tx => {
      await tx.contactVerification.updateMany({ where: { userId, channel: dto.channel, verifiedAt: null }, data: { expiresAt: new Date() } });
      await tx.contactVerification.create({ data: { userId, channel: dto.channel, destination, tokenHash: hashToken(code), expiresAt } });
    });
    void this.audit.record({ actorId: userId, action: 'CONTACT_VERIFICATION_REQUESTED', entityType: 'User', entityId: userId, metadata: { channel: dto.channel }, ...meta });
    const debug = process.env.AUTH_VERIFICATION_DEBUG === 'true' && process.env.NODE_ENV !== 'production';
    return { requested: true, channel: dto.channel, expiresAt, delivery: 'provider_pending', ...(debug ? { code } : {}) };
  }

  async confirmVerification(userId: string, dto: ContactVerificationConfirmDto, meta: RequestMeta = {}) {
    const verification = await this.prisma.contactVerification.findFirst({ where: {
      userId, channel: dto.channel, tokenHash: hashToken(dto.code), verifiedAt: null, expiresAt: { gt: new Date() },
    }, orderBy: { createdAt: 'desc' } });
    if (!verification) throw new BadRequestException('That verification code is invalid or has expired.');
    await this.prisma.$transaction(async tx => {
      const changed = await tx.contactVerification.updateMany({ where: { id: verification.id, verifiedAt: null }, data: { verifiedAt: new Date() } });
      if (!changed.count) throw new BadRequestException('That verification code has already been used.');
      await tx.user.update({ where: { id: userId }, data: dto.channel === 'EMAIL' ? { emailVerifiedAt: new Date() } : { phoneVerifiedAt: new Date() } });
    });
    void this.audit.record({ actorId: userId, action: 'CONTACT_VERIFIED', entityType: 'User', entityId: userId, metadata: { channel: dto.channel }, ...meta });
    return { verified: true, channel: dto.channel };
  }

  async changePassword(userId: string, dto: ChangePasswordDto, meta: RequestMeta = {}) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) throw new UnauthorizedException('Current password is incorrect.');
    if (dto.currentPassword === dto.newPassword) throw new BadRequestException('Choose a different password.');
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(dto.newPassword, 12) } }),
      this.prisma.refreshSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date(), lastUsedAt: new Date() } }),
    ]);
    void this.audit.record({ actorId: userId, action: 'PASSWORD_CHANGED', entityType: 'User', entityId: userId, ...meta });
    return { changed: true, signedOut: true };
  }

  publicUser(user: Pick<User, 'id' | 'name' | 'email' | 'phone' | 'role' | 'emailVerifiedAt' | 'phoneVerifiedAt'>) {
    return { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role,
      emailVerifiedAt: user.emailVerifiedAt, phoneVerifiedAt: user.phoneVerifiedAt };
  }

  private async issue(user: User, meta: RequestMeta, action: string) {
    const refreshToken = newToken();
    await this.prisma.refreshSession.create({ data: {
      userId: user.id, tokenHash: hashToken(refreshToken), expiresAt: expiry(REFRESH_DAYS),
      userAgent: meta.userAgent?.slice(0, 500), ipAddress: meta.ipAddress,
    } });
    void this.audit.record({ actorId: user.id, action, entityType: 'User', entityId: user.id, ...meta });
    return { accessToken: this.jwt.sign({ sub: user.id, role: user.role }), refreshToken, user: this.publicUser(user) };
  }
}
