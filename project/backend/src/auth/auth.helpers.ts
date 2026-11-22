import { ForbiddenException, UnsupportedMediaTypeException } from '@nestjs/common';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import { Actor, requireSameOrigin } from './auth.service';

export type RoleName = Actor['role'];
export type DbClient = PrismaClient | Prisma.TransactionClient;

export function requireRoles(actor: Actor, allowed: RoleName[]): void {
  if (!allowed.includes(actor.role)) {
    throw new ForbiddenException('Vai trò hiện tại không có quyền thực hiện thao tác này.');
  }
}

export function requireJsonMutation(req: Request): void {
  requireSameOrigin(req);
  if (!req.is('application/json')) {
    throw new UnsupportedMediaTypeException('Cần gửi dữ liệu JSON.');
  }
}

export function toNum(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value);
  if (value && typeof value === 'object' && 'toNumber' in value && typeof (value as { toNumber: () => number }).toNumber === 'function') {
    return (value as { toNumber: () => number }).toNumber();
  }
  return Number(value ?? 0);
}

export function vnDayBounds(reference = new Date()): { startOfDay: Date; endOfDay: Date; dateLabel: string } {
  const vnNow = new Date(reference.getTime() + 7 * 3600_000);
  const y = vnNow.getUTCFullYear();
  const m = vnNow.getUTCMonth();
  const d = vnNow.getUTCDate();
  const startOfDay = new Date(Date.UTC(y, m, d, -7, 0, 0, 0));
  const endOfDay = new Date(Date.UTC(y, m, d, 24 - 7, 0, 0, 0));
  const dateLabel = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(reference);
  return { startOfDay, endOfDay, dateLabel };
}

export function intervalsConflictWithBuffer(
  startA: Date,
  endA: Date,
  startB: Date,
  endB: Date,
  bufferMinutes = 0,
): boolean {
  const bufMs = Math.max(0, bufferMinutes) * 60_000;
  return startA.getTime() < endB.getTime() + bufMs && startB.getTime() < endA.getTime() + bufMs;
}

export async function writeAudit(
  db: DbClient,
  actor: Actor | { id?: string | null; name: string; role: string },
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  metadata?: unknown,
): Promise<void> {
  await db.auditLog.create({
    data: {
      actorAccountId: 'id' in actor && actor.id ? actor.id : null,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      entityType,
      entityId,
      summary,
      metadata: metadata !== undefined ? JSON.stringify(metadata) : null,
    },
  });
}
