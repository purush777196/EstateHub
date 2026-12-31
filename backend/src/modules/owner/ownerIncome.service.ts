import { z } from 'zod';
import { prisma } from '../../config/database.js';

export const incomeQuerySchema = z.object({
  propertyId: z.string().uuid('Invalid property ID').optional(),
}).strict();

const owner = (id: string) => ({ id, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null } as const);

interface ExpenseMetadata {
  propertyId?: string;
  amount?: number;
}

export async function getOwnerIncomeSummary(ownerId: string, propertyId?: string) {
  const properties = await prisma.property.findMany({
    where: {
      ownerId,
      owner: owner(ownerId),
      listingType: 'RENT',
      archivedAt: null,
      status: { not: 'ARCHIVED' },
      ...(propertyId ? { id: propertyId } : {}),
    },
    select: {
      id: true,
      title: true,
      location: { select: { city: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const leases = await prisma.rentalApplication.findMany({
    where: {
      ownerId,
      status: 'APPROVED',
      property: { ownerId, owner: owner(ownerId) },
      ...(propertyId ? { propertyId } : {}),
    },
    select: {
      propertyId: true,
      monthlyRent: true,
    },
  });

  const expenseLogs = await prisma.auditLog.findMany({
    where: {
      actorId: ownerId,
      entityType: 'PROPERTY_EXPENSE',
    },
    select: {
      entityId: true,
      metadata: true,
    },
  });

  const incomeByProperty = new Map<string, number>();
  for (const lease of leases) {
    incomeByProperty.set(
      lease.propertyId,
      (incomeByProperty.get(lease.propertyId) ?? 0) + Number(lease.monthlyRent),
    );
  }

  const expensesByProperty = new Map<string, number>();
  for (const log of expenseLogs) {
    const meta = (log.metadata ?? {}) as ExpenseMetadata;
    const pid = meta.propertyId ?? log.entityId;
    if (propertyId && pid !== propertyId) continue;
    const amount = Number(meta.amount ?? 0);
    if (Number.isFinite(amount) && amount > 0) {
      expensesByProperty.set(pid, (expensesByProperty.get(pid) ?? 0) + amount);
    }
  }

  const items = properties.map(property => {
    const rentalIncome = incomeByProperty.get(property.id) ?? 0;
    const expenses = expensesByProperty.get(property.id) ?? 0;
    return {
      propertyId: property.id,
      propertyTitle: property.title,
      city: property.location.city,
      rentalIncome,
      expenses,
      netIncome: rentalIncome - expenses,
    };
  });

  const totalRentalIncome = items.reduce((sum, item) => sum + item.rentalIncome, 0);
  const totalExpenses = items.reduce((sum, item) => sum + item.expenses, 0);

  return {
    summary: {
      propertyCount: items.length,
      totalRentalIncome,
      totalExpenses,
      netIncome: totalRentalIncome - totalExpenses,
    },
    properties: items,
  };
}
