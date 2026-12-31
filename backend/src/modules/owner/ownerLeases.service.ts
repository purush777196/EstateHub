import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const leaseIdParamSchema = z.object({
  id: z.string().uuid('Invalid lease ID'),
});

export const renewalDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  newDurationMonths: z.number().int().min(1).max(60).optional(),
  newMonthlyRent: z.number().finite().positive().max(999999999.99).optional(),
  note: z.string().trim().max(500).optional(),
}).strict();

const owner = (id: string) => ({ id, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null } as const);

function computeEndDate(moveInDate: Date, durationMonths: number) {
  const end = new Date(moveInDate);
  end.setMonth(end.getMonth() + durationMonths);
  return end;
}

export async function listOwnerLeases(ownerId: string) {
  const leases = await prisma.rentalApplication.findMany({
    where: {
      ownerId,
      status: 'APPROVED',
      property: { ownerId, owner: owner(ownerId) },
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
      property: { select: { title: true, location: { select: { city: true } } } },
      tenant: { select: { email: true } },
    },
    orderBy: { moveInDate: 'desc' },
  });

  return leases.map(lease => ({
    id: lease.id,
    propertyId: lease.propertyId,
    propertyTitle: lease.property.title,
    city: lease.property.location.city,
    tenantId: lease.tenantId,
    tenantName: lease.applicantName,
    tenantEmail: lease.tenant.email,
    monthlyRent: Number(lease.monthlyRent),
    startDate: lease.moveInDate,
    endDate: computeEndDate(new Date(lease.moveInDate), lease.leaseDurationMonths),
    leaseDurationMonths: lease.leaseDurationMonths,
    status: lease.status,
  }));
}

export async function getOwnerLeaseHistory(ownerId: string, leaseId: string) {
  const lease = await prisma.rentalApplication.findFirst({
    where: {
      id: leaseId,
      ownerId,
      status: 'APPROVED',
      property: { ownerId, owner: owner(ownerId) },
    },
    select: { id: true },
  });
  if (!lease) {
    throw ApiError.notFound('Lease not found for your properties');
  }

  return prisma.auditLog.findMany({
    where: { entityType: 'LEASE_RENEWAL', entityId: leaseId },
    select: { id: true, action: true, metadata: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
}

export async function reviewLeaseRenewal(
  ownerId: string,
  leaseId: string,
  input: z.infer<typeof renewalDecisionSchema>,
) {
  const existing = await prisma.rentalApplication.findFirst({
    where: {
      id: leaseId,
      ownerId,
      status: 'APPROVED',
      property: { ownerId, owner: owner(ownerId) },
    },
    select: {
      id: true,
      tenantId: true,
      leaseDurationMonths: true,
      monthlyRent: true,
      moveInDate: true,
      property: { select: { title: true } },
    },
  });
  if (!existing) {
    throw ApiError.notFound('Active lease not found for your properties');
  }

  return prisma.$transaction(async tx => {
    const nextDuration = input.decision === 'APPROVED'
      ? existing.leaseDurationMonths + (input.newDurationMonths ?? 12)
      : existing.leaseDurationMonths;
    const nextRent = input.decision === 'APPROVED' && input.newMonthlyRent
      ? input.newMonthlyRent
      : Number(existing.monthlyRent);

    const updated = input.decision === 'APPROVED'
      ? await tx.rentalApplication.update({
          where: { id: leaseId },
          data: {
            leaseDurationMonths: nextDuration,
            monthlyRent: nextRent,
          },
          select: { id: true, leaseDurationMonths: true, monthlyRent: true, moveInDate: true },
        })
      : {
          id: existing.id,
          leaseDurationMonths: existing.leaseDurationMonths,
          monthlyRent: existing.monthlyRent,
          moveInDate: existing.moveInDate,
        };

    await tx.auditLog.create({
      data: {
        actorId: ownerId,
        actorRole: 'PROPERTY_OWNER',
        action: `LEASE_RENEWAL_${input.decision}`,
        entityType: 'LEASE_RENEWAL',
        entityId: leaseId,
        metadata: {
          decision: input.decision,
          previousDurationMonths: existing.leaseDurationMonths,
          newDurationMonths: nextDuration,
          previousMonthlyRent: Number(existing.monthlyRent),
          newMonthlyRent: nextRent,
          note: input.note ?? null,
        },
      },
    });

    await tx.notification.create({
      data: {
        userId: existing.tenantId,
        title: input.decision === 'APPROVED' ? 'Lease Renewal Approved' : 'Lease Renewal Update',
        message: input.decision === 'APPROVED'
          ? `Your lease renewal for ${existing.property.title} was approved for ${nextDuration} total months at INR ${nextRent.toLocaleString('en-IN')}/mo.`
          : `Your lease renewal request for ${existing.property.title} was rejected.${input.note ? ` Note: ${input.note}` : ''}`,
        type: input.decision === 'APPROVED' ? 'SUCCESS' : 'INFO',
        link: '/dashboard/tenant/leases',
      },
    });

    return {
      id: updated.id,
      decision: input.decision,
      leaseDurationMonths: updated.leaseDurationMonths,
      monthlyRent: Number(updated.monthlyRent),
      endDate: computeEndDate(new Date(updated.moveInDate), updated.leaseDurationMonths),
    };
  });
}
