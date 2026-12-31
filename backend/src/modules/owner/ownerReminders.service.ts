import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const leaseIdParamSchema = z.object({
  leaseId: z.string().uuid('Invalid lease ID'),
});

export const reminderBodySchema = z.object({
  message: z.string().trim().max(500).optional(),
  optInConfirmed: z.boolean().default(true),
}).strict();

const owner = (id: string) => ({ id, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null } as const);

export async function listOverdueRent(ownerId: string) {
  const now = new Date();
  const leases = await prisma.rentalApplication.findMany({
    where: {
      ownerId,
      status: 'APPROVED',
      moveInDate: { lte: now },
      property: { ownerId, owner: owner(ownerId) },
    },
    select: {
      id: true,
      propertyId: true,
      tenantId: true,
      applicantName: true,
      monthlyRent: true,
      moveInDate: true,
      property: { select: { title: true, location: { select: { city: true } } } },
      tenant: { select: { email: true } },
    },
    orderBy: { moveInDate: 'asc' },
  });

  const items = leases.map(lease => {
    const overdueAmount = Number(lease.monthlyRent);
    const daysOverdue = Math.max(
      1,
      Math.floor((now.getTime() - new Date(lease.moveInDate).getTime()) / (1000 * 60 * 60 * 24)),
    );
    return {
      leaseId: lease.id,
      propertyId: lease.propertyId,
      propertyTitle: lease.property.title,
      city: lease.property.location.city,
      tenantId: lease.tenantId,
      tenantName: lease.applicantName,
      tenantEmail: lease.tenant.email,
      overdueAmount,
      daysOverdue,
      moveInDate: lease.moveInDate,
    };
  });

  return {
    summary: {
      overdueCount: items.length,
      totalOverdueAmount: items.reduce((sum, item) => sum + item.overdueAmount, 0),
    },
    items,
  };
}

export async function sendRentReminder(
  ownerId: string,
  leaseId: string,
  options: { message?: string; optInConfirmed: boolean },
) {
  if (!options.optInConfirmed) {
    throw ApiError.badRequest('Tenant notification opt-in is required to send a reminder');
  }

  const lease = await prisma.rentalApplication.findFirst({
    where: {
      id: leaseId,
      ownerId,
      status: 'APPROVED',
      property: { ownerId, owner: owner(ownerId) },
    },
    select: {
      id: true,
      tenantId: true,
      applicantName: true,
      monthlyRent: true,
      property: { select: { title: true } },
    },
  });

  if (!lease) {
    throw ApiError.notFound('Active lease not found for your properties');
  }

  const link = `/dashboard/tenant/payments?lease=${lease.id}`;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const duplicate = await prisma.notification.findFirst({
    where: {
      userId: lease.tenantId,
      title: 'Overdue Rent Reminder',
      link,
      createdAt: { gte: startOfDay },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw ApiError.conflict('A rent reminder has already been sent for this lease today');
  }

  const amount = Number(lease.monthlyRent);
  const notification = await prisma.notification.create({
    data: {
      userId: lease.tenantId,
      title: 'Overdue Rent Reminder',
      message: options.message?.trim()
        ? options.message.trim()
        : `Friendly reminder: rent of INR ${amount.toLocaleString('en-IN')} is overdue for ${lease.property.title}.`,
      type: 'WARNING',
      link,
    },
    select: { id: true, userId: true, title: true, type: true, createdAt: true },
  });

  return {
    leaseId: lease.id,
    tenantId: lease.tenantId,
    notification,
  };
}
