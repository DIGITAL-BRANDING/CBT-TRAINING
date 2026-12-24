import { CanActivate, ExecutionContext, Injectable, SetMetadata, UseGuards, applyDecorators } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { JwtAuthGuard, RolesGuard, ROLES_KEY } from './auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

export const PERMISSION_KEY = 'kindness_permissions';

export const PERMISSIONS = {
  ADMIN_ACCESS: 'admin.access',
  USERS_MANAGE: 'users.manage',
  QUESTIONS_IMPORT: 'questions.import',
  QUESTIONS_PUBLISH: 'questions.publish',
  CONTENT_MANAGE: 'content.manage',
  SERVICES_READ: 'services.read',
  SERVICES_MANAGE: 'services.manage',
  PRICING_MANAGE: 'pricing.manage',
  FINANCE_READ: 'finance.read',
  FINANCE_MANAGE: 'finance.manage',
  TEACHERS_MANAGE: 'teachers.manage',
  REPORTS_READ: 'reports.read',
} as const;

export type PermissionCode = typeof PERMISSIONS[keyof typeof PERMISSIONS];

/** Permission checks supplement the existing role checks; they do not replace them. */
export const RequirePermissions = (...permissions: PermissionCode[]) =>
  SetMetadata(PERMISSION_KEY, permissions);

/** Auth + role + permission in a deterministic guard order for sensitive endpoints. */
export const AuthWithPermissions = (permissions: PermissionCode[], ...roles: Role[]) =>
  applyDecorators(
    SetMetadata(ROLES_KEY, roles),
    SetMetadata(PERMISSION_KEY, permissions),
    UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard),
    ApiBearerAuth(),
  );

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly db: PrismaService, private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<PermissionCode[]>(PERMISSION_KEY, [context.getHandler(), context.getClass()]);
    if (!required?.length) return true;
    const user = context.switchToHttp().getRequest().user as { id?: string; role?: string } | undefined;
    if (!user?.id || !user.role) return false;
    // ADMIN remains the compatibility superuser while all ordinary staff permissions are data-driven.
    if (user.role === 'ADMIN') return true;
    const count = await this.db.rolePermission.count({ where: { role: user.role as any, permissionCode: { in: required } } });
    return count === required.length;
  }
}

/** A small, non-blocking audit writer used by security-sensitive flows. */
export type AuditInput = {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
};

@Injectable()
export class AuditService {
  constructor(private readonly db: PrismaService) {}

  async record(input: AuditInput) {
    try {
      return await this.db.auditEvent.create({ data: {
        actorId: input.actorId || null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId || null,
        ...(input.metadata ? { metadata: input.metadata as Prisma.InputJsonValue } : {}),
        ipAddress: input.ipAddress || null,
        userAgent: input.userAgent?.slice(0, 500) || null,
      } });
    } catch {
      // Auditing must never make a valid login or business operation fail.
      return null;
    }
  }
}
