import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { normalizePhone } from '../common/phone';
import { LoginDto, RegisterDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  async register(dto: RegisterDto) {
    if (!dto.email && !dto.phone) throw new BadRequestException('Provide an email or a phone number');
    const email = dto.email?.trim().toLowerCase();
    const phone = dto.phone ? normalizePhone(dto.phone) : undefined;

    const or = [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])];
    if (await this.prisma.user.findFirst({ where: { OR: or } })) {
      throw new ConflictException('An account with these details already exists');
    }
    const user = await this.prisma.user.create({
      data: { name: dto.name.trim(), email, phone, passwordHash: await bcrypt.hash(dto.password, 12) },
    });
    return this.issue(user);
  }

  async login(dto: LoginDto) {
    const id = dto.identifier.trim();
    const user = await this.prisma.user.findUnique({
      where: id.includes('@') ? { email: id.toLowerCase() } : { phone: normalizePhone(id) },
    });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.issue(user);
  }

  private issue(user: User) {
    return {
      accessToken: this.jwt.sign({ sub: user.id, role: user.role }),
      user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role },
    };
  }
}
