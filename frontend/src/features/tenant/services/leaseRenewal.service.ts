import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';

export type LeaseRenewalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

export interface LeaseRenewalDto {
  id: string;
  agreementId: string;
  propertyId: string;
  propertyTitle: string;
  propertyAddress: string;
  propertyCity: string;
  tenantId: string;
  tenantName: string;
  ownerId: string;
  ownerName: string;
  currentStartDate: string;
  currentEndDate: string;
  currentMonthlyRent: number;
  currentAgreementStatus: string;
  proposedDurationMonths: number;
  proposedStartDate: string;
  proposedEndDate: string;
  message: string;
  ownerDecisionNote: string | null;
  status: LeaseRenewalStatus;
  canWithdraw: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LeaseRenewalsListPayload {
  items: LeaseRenewalDto[];
  count: number;
}

export const createLeaseRenewalFormSchema = z.object({
  agreementId: z.string().trim().min(1, 'Please select an active lease'),
  proposedDurationMonths: z.coerce
    .number({ invalid_type_error: 'Proposed duration must be a number' })
    .int('Duration must be a whole number of months')
    .min(1, 'Minimum renewal duration is 1 month')
    .max(60, 'Maximum renewal duration is 60 months'),
  proposedStartDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format'),
  message: z
    .string()
    .trim()
    .max(1000, 'Message cannot exceed 1000 characters')
    .optional(),
});

export type CreateLeaseRenewalFormValues = z.infer<
  typeof createLeaseRenewalFormSchema
>;

export function calculateExpectedRenewalWindow(
  currentEndDateStr: string,
  durationMonths: number,
  requestedStartDateStr?: string,
) {
  const safeEnd = currentEndDateStr.slice(0, 10);
  const endDate = new Date(`${safeEnd}T00:00:00.000Z`);
  if (Number.isNaN(endDate.getTime())) {
    return { proposedStartDate: safeEnd, proposedEndDate: safeEnd };
  }

  let startDate = new Date(
    Date.UTC(
      endDate.getUTCFullYear(),
      endDate.getUTCMonth(),
      endDate.getUTCDate() + 1,
    ),
  );

  if (requestedStartDateStr && /^\d{4}-\d{2}-\d{2}$/.test(requestedStartDateStr)) {
    const customStart = new Date(`${requestedStartDateStr}T00:00:00.000Z`);
    if (!Number.isNaN(customStart.getTime())) {
      startDate = customStart;
    }
  }

  const endOut = new Date(
    Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth() + durationMonths,
      startDate.getUTCDate() - 1,
    ),
  );

  return {
    proposedStartDate: startDate.toISOString().slice(0, 10),
    proposedEndDate: endOut.toISOString().slice(0, 10),
  };
}

export function getLeaseExpiryCountdown(
  endDateStr: string,
  status: string,
  now = new Date(),
) {
  const endUtc = Date.parse(`${endDateStr.slice(0, 10)}T00:00:00.000Z`);
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );

  if (Number.isNaN(endUtc) || status === 'EXPIRED' || endUtc < todayUtc) {
    return { daysRemaining: 0, label: 'Expired', expired: true };
  }

  const daysRemaining = Math.max(0, Math.round((endUtc - todayUtc) / 86_400_000));
  if (daysRemaining === 0) {
    return { daysRemaining: 0, label: 'Expires today', expired: false };
  }

  return {
    daysRemaining,
    label: `${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining`,
    expired: false,
  };
}

const STORAGE_KEY_PREFIX = 'estatehub-lease-renewals-';

function readStoredMockRenewals(tenantId: string): LeaseRenewalDto[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${tenantId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LeaseRenewalDto[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredMockRenewals(tenantId: string, items: LeaseRenewalDto[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${tenantId}`, JSON.stringify(items));
  } catch {
    // Ignore storage limits
  }
}

export const leaseRenewalService = {
  async listRenewals(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<LeaseRenewalsListPayload>> {
    if (!useMock) {
      return backendApiClient.get<LeaseRenewalsListPayload>(
        '/tenant/lease-renewals',
        { bypassMockGuard: true },
      );
    }

    const userId = useAuthStore.getState().currentUser?.id ?? 'tenant-001';
    const items = readStoredMockRenewals(userId);
    return {
      success: true,
      data: { items, count: items.length },
      source: 'MOCK',
    };
  },

  async submitRenewal(
    values: CreateLeaseRenewalFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<LeaseRenewalDto>> {
    const parsed = createLeaseRenewalFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid renewal request fields',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<LeaseRenewalDto>(
        '/tenant/lease-renewals',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const agreement = usePropertyStore
      .getState()
      .rentalAgreements.find((a) => a.id === parsed.data.agreementId);

    if (!agreement) {
      return {
        success: false,
        statusCode: 404,
        error: 'Rental agreement not found.',
        source: 'MOCK',
      };
    }

    const countdown = getLeaseExpiryCountdown(agreement.endDate, agreement.status);
    if (countdown.expired) {
      return {
        success: false,
        statusCode: 400,
        error: 'Lease renewal requests can only be submitted for eligible active leases.',
        source: 'MOCK',
      };
    }

    if (parsed.data.proposedStartDate < agreement.endDate) {
      return {
        success: false,
        statusCode: 400,
        error: 'Proposed renewal start date cannot precede current lease expiry.',
        source: 'MOCK',
      };
    }

    const user = useAuthStore.getState().currentUser;
    const tenantId = user?.id ?? 'tenant-001';
    const currentItems = readStoredMockRenewals(tenantId);

    const existingPending = currentItems.find(
      (r) => r.agreementId === agreement.id && r.status === 'PENDING',
    );
    if (existingPending) {
      return {
        success: false,
        statusCode: 409,
        error: 'You already have a pending lease renewal request for this agreement.',
        source: 'MOCK',
      };
    }

    const { proposedStartDate, proposedEndDate } = calculateExpectedRenewalWindow(
      agreement.endDate,
      parsed.data.proposedDurationMonths,
      parsed.data.proposedStartDate,
    );
    const now = new Date().toISOString();

    const record: LeaseRenewalDto = {
      id: `ren-${Date.now()}`,
      agreementId: agreement.id,
      propertyId: agreement.propertyId,
      propertyTitle: agreement.propertyTitle,
      propertyAddress: agreement.propertyAddress,
      propertyCity: '',
      tenantId,
      tenantName: user?.name ?? agreement.tenantName,
      ownerId: agreement.ownerId,
      ownerName: agreement.ownerName,
      currentStartDate: agreement.startDate,
      currentEndDate: agreement.endDate,
      currentMonthlyRent: agreement.monthlyRent,
      currentAgreementStatus: agreement.status,
      proposedDurationMonths: parsed.data.proposedDurationMonths,
      proposedStartDate,
      proposedEndDate,
      message: parsed.data.message?.trim() ?? '',
      ownerDecisionNote: null,
      status: 'PENDING',
      canWithdraw: true,
      createdAt: now,
      updatedAt: now,
    };

    writeStoredMockRenewals(tenantId, [record, ...currentItems]);

    return {
      success: true,
      statusCode: 201,
      message: `Renewal request sent to owner ${agreement.ownerName}.`,
      data: record,
      source: 'MOCK',
    };
  },

  async withdrawRenewal(
    renewalId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<LeaseRenewalDto>> {
    if (!useMock) {
      return backendApiClient.patch<LeaseRenewalDto>(
        `/tenant/lease-renewals/${renewalId}/withdraw`,
        {},
        { bypassMockGuard: true },
      );
    }

    const tenantId = useAuthStore.getState().currentUser?.id ?? 'tenant-001';
    const currentItems = readStoredMockRenewals(tenantId);
    const target = currentItems.find((r) => r.id === renewalId);

    if (!target) {
      return {
        success: false,
        statusCode: 404,
        error: 'Lease renewal request not found.',
        source: 'MOCK',
      };
    }

    if (target.status !== 'PENDING') {
      return {
        success: false,
        statusCode: 400,
        error: `Renewal requests with status ${target.status} cannot be withdrawn.`,
        source: 'MOCK',
      };
    }

    const updated: LeaseRenewalDto = {
      ...target,
      status: 'WITHDRAWN',
      canWithdraw: false,
      updatedAt: new Date().toISOString(),
    };

    writeStoredMockRenewals(
      tenantId,
      currentItems.map((r) => (r.id === renewalId ? updated : r)),
    );

    return {
      success: true,
      statusCode: 200,
      message: 'Lease renewal request withdrawn.',
      data: updated,
      source: 'MOCK',
    };
  },
};
