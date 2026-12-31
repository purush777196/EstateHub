import { z } from 'zod';
import { prisma } from '../../config/database.js';

export const rentQuerySchema = z.object({
  propertyId: z.string().uuid('Invalid property ID').optional(),
  tenantId: z.string().uuid('Invalid tenant ID').optional(),
}).strict();

const owner = (id: string) => ({ id, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null } as const);

export async function getOwnerRentCollection(
  ownerId: string,
  filters: { propertyId?: string; tenantId?: string } = {},
) {
  const leases = await prisma.rentalApplication.findMany({
    where: {
      ownerId,
      status: 'APPROVED',
      property: { ownerId, owner: owner(ownerId) },
      ...(filters.propertyId ? { propertyId: filters.propertyId } : {}),
      ...(filters.tenantId ? { tenantId: filters.tenantId } : {}),
    },
    select: {
      id: true,
      propertyId: true,
      tenantId: true,
      applicantName: true,
      monthlyRent: true,
      moveInDate: true,
      leaseDurationMonths: true,
      status: true,
      property: {
        select: { id: true, title: true, location: { select: { city: true } } },
      },
      tenant: {
        select: { id: true, email: true },
      },
    },
    orderBy: { moveInDate: 'desc' },
  });

  const items = leases.map(lease => {
    const monthlyRent = Number(lease.monthlyRent);
    const totalDue = monthlyRent;
    const totalPaid = 0;
    const outstanding = Math.max(0, totalDue - totalPaid);

    return {
      leaseId: lease.id,
      propertyId: lease.propertyId,
      propertyTitle: lease.property.title,
      city: lease.property.location.city,
      tenantId: lease.tenantId,
      tenantName: lease.applicantName,
      tenantEmail: lease.tenant.email,
      monthlyRent,
      moveInDate: lease.moveInDate,
      leaseDurationMonths: lease.leaseDurationMonths,
      rentDue: totalDue,
      rentPaid: totalPaid,
      outstanding,
      paymentStatus: outstanding === 0 ? ('PAID' as const) : ('PENDING' as const),
    };
  });

  const summary = {
    activeLeases: items.length,
    totalRentDue: items.reduce((sum, item) => sum + item.rentDue, 0),
    totalRentPaid: items.reduce((sum, item) => sum + item.rentPaid, 0),
    totalOutstanding: items.reduce((sum, item) => sum + item.outstanding, 0),
  };

  return { summary, items };
}
