import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';

export const expiryQuerySchema = z.object({
  daysAhead: z.coerce.number().int().min(1).max(180).default(30),
});

export type ExpiryQuery = z.infer<typeof expiryQuerySchema>;

function getBucket(daysRemaining: number): string {
  if (daysRemaining <= 7) return '7D';
  if (daysRemaining <= 30) return '30D';
  return '90D';
}

export const legalExpiryReminderService = {
  async findExpiring(daysAhead: number) {
    const now = new Date();
    const cutoff = new Date(now.getTime() + daysAhead * 86_400_000);

    const agreements = await prisma.rentalAgreement.findMany({
      where: {
        status: { in: ['ACTIVE', 'EXPIRING_SOON'] },
        endDate: { gte: now, lte: cutoff },
      },
      select: {
        id: true,
        propertyId: true,
        tenantId: true,
        ownerId: true,
        endDate: true,
        status: true,
      },
      orderBy: { endDate: 'asc' },
    });

    return agreements.map((a) => {
      const daysRemaining = Math.max(
        0,
        Math.ceil((a.endDate.getTime() - now.getTime()) / 86_400_000),
      );
      return {
        agreementId: a.id,
        propertyId: a.propertyId,
        tenantId: a.tenantId,
        ownerId: a.ownerId,
        endDate: a.endDate.toISOString().slice(0, 10),
        daysRemaining,
        bucket: getBucket(daysRemaining),
      };
    });
  },

  async issueReminders(
    actorId: string,
    actorRole: UserRole,
    daysAhead: number,
    httpRequestId?: string,
  ) {
    const expiring = await this.findExpiring(daysAhead);
    const issued: Array<Record<string, unknown>> = [];
    const skipped: string[] = [];

    for (const item of expiring) {
      const dedupeKey = `${item.agreementId}:${item.endDate}:${item.bucket}`;
      const exists = await prisma.auditLog.findFirst({
        where: {
          entityType: 'LEGAL_EXPIRY_REMINDER',
          entityId: dedupeKey,
          action: 'EXPIRY_REMINDER_ISSUED',
        },
        select: { id: true },
      });

      if (exists) {
        skipped.push(dedupeKey);
        continue;
      }

      await prisma.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'EXPIRY_REMINDER_ISSUED',
          entityType: 'LEGAL_EXPIRY_REMINDER',
          entityId: dedupeKey,
          requestId: httpRequestId,
          metadata: { ...item, dedupeKey },
        },
      });
      issued.push({ ...item, dedupeKey });
    }

    return {
      scannedCount: expiring.length,
      issuedCount: issued.length,
      skippedDuplicatesCount: skipped.length,
      issued,
      skippedKeys: skipped,
    };
  },
};
