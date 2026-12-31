import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';

export type MoveRequestType = 'MOVE_IN' | 'MOVE_OUT';
export type MoveStatus =
  | 'SUBMITTED'
  | 'REQUESTED'
  | 'INSPECTION_PENDING'
  | 'OWNER_APPROVED'
  | 'COMPLETED'
  | 'CANCELLED';
export type InspectionStatus = 'PENDING' | 'SCHEDULED' | 'PASSED' | 'ISSUES_NOTED';
export type DepositRefundStatus =
  | 'HELD_IN_ESCROW'
  | 'PENDING_SETTLEMENT'
  | 'PARTIAL_REFUND'
  | 'REFUNDED';

export interface MoveChecklistItem {
  id: string;
  label: string;
  category: 'MOVE_IN' | 'CONDITION';
  checked: boolean;
  conditionNote?: string;
}

export interface MoveLeaseOption {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyAddress: string;
  ownerId: string;
  ownerName: string;
  startDate: string;
  endDate: string;
  securityDeposit: number;
  status: string;
}

export interface TenancyMoveRecordDto {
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
  moveType: MoveRequestType;
  moveDate: string;
  keyHandoverConfirmed: boolean;
  electricityMeterReading: number | null;
  waterMeterReading: number | null;
  checklistItems: MoveChecklistItem[];
  reason: string;
  notes: string;
  inspectionStatus: InspectionStatus;
  ownerConfirmed: boolean;
  ownerConfirmedAt: string | null;
  depositAmount: number;
  refundStatus: DepositRefundStatus;
  refundAmount: number | null;
  refundReference: string | null;
  status: MoveStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MoveActivityEntry {
  id: string;
  entityId: string;
  action: string;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
}

export interface DepositRefundSummary {
  agreementId: string;
  propertyTitle: string;
  securityDeposit: number;
  refundStatus: DepositRefundStatus;
  refundAmount: number | null;
  refundReference: string | null;
  inspectionStatus: InspectionStatus;
  ownerConfirmed: boolean;
}

export interface MoveManagementOverviewDto {
  leases: MoveLeaseOption[];
  moveInRecord: TenancyMoveRecordDto | null;
  activeMoveOutRequest: TenancyMoveRecordDto | null;
  refundSummary: DepositRefundSummary | null;
  activities: MoveActivityEntry[];
}

export interface MoveHistoryPayload {
  items: TenancyMoveRecordDto[];
  count: number;
  activities: MoveActivityEntry[];
}

export const DEFAULT_MOVE_CHECKLIST: MoveChecklistItem[] = [
  {
    id: 'chk-keys',
    label: 'Main door keys, mailbox keys & access cards received',
    category: 'MOVE_IN',
    checked: true,
  },
  {
    id: 'chk-elec',
    label: 'Electrical switches, MCB panel & ceiling fixtures inspected',
    category: 'CONDITION',
    checked: true,
  },
  {
    id: 'chk-plumb',
    label: 'Plumbing taps, geyser & water pressure checked',
    category: 'CONDITION',
    checked: true,
  },
  {
    id: 'chk-walls',
    label: 'Walls, paint, flooring & balcony doors condition verified',
    category: 'CONDITION',
    checked: false,
  },
];

export const submitMoveInSchema = z.object({
  agreementId: z.string().trim().min(1, 'Active lease is required'),
  moveInDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Move-in date must be YYYY-MM-DD'),
  keyHandoverConfirmed: z
    .boolean()
    .refine((val) => val === true, 'Please confirm key handover before submitting'),
  electricityMeterReading: z.coerce
    .number({ invalid_type_error: 'Electricity meter reading must be a number' })
    .finite()
    .min(0, 'Electricity reading cannot be negative'),
  waterMeterReading: z.coerce
    .number({ invalid_type_error: 'Water meter reading must be a number' })
    .finite()
    .min(0, 'Water reading cannot be negative'),
  checklistItems: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        category: z.enum(['MOVE_IN', 'CONDITION']),
        checked: z.boolean(),
        conditionNote: z.string().optional(),
      }),
    )
    .min(1),
  notes: z.string().trim().max(1000).optional(),
});

export const submitMoveOutSchema = z.object({
  agreementId: z.string().trim().min(1, 'Active lease is required'),
  preferredMoveOutDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Preferred move-out date must be YYYY-MM-DD'),
  reason: z
    .string()
    .trim()
    .min(5, 'Move-out reason must be at least 5 characters')
    .max(1000, 'Move-out reason cannot exceed 1000 characters'),
  electricityMeterReading: z.coerce.number().min(0).optional(),
  waterMeterReading: z.coerce.number().min(0).optional(),
});

export type SubmitMoveInValues = z.infer<typeof submitMoveInSchema>;
export type SubmitMoveOutValues = z.infer<typeof submitMoveOutSchema>;

const MOVE_STORAGE_PREFIX = 'estatehub-tenant-moves-';
const ACTIVITY_STORAGE_PREFIX = 'estatehub-tenant-move-activity-';

const ACTIVE_MOVE_OUT_STATUSES: MoveStatus[] = [
  'REQUESTED',
  'INSPECTION_PENDING',
  'OWNER_APPROVED',
];

function readJsonArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as T[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(key: string, items: T[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage limits
  }
}

function resolveAuthorizedRefundFromStore(
  tenantId: string,
  propertyTitle: string,
  securityDeposit: number,
  latestMoveOut: TenancyMoveRecordDto | null,
): DepositRefundSummary {
  const storeRefund = usePropertyStore
    .getState()
    .refunds.find(
      (r) => r.userId === tenantId && r.propertyTitle === propertyTitle,
    );

  if (storeRefund) {
    return {
      agreementId: latestMoveOut?.agreementId ?? '',
      propertyTitle,
      securityDeposit,
      refundStatus:
        storeRefund.status === 'APPROVED' ? 'REFUNDED' : 'PENDING_SETTLEMENT',
      refundAmount: storeRefund.status === 'APPROVED' ? storeRefund.amount : null,
      refundReference: storeRefund.id,
      inspectionStatus:
        latestMoveOut?.inspectionStatus ??
        (storeRefund.status === 'APPROVED' ? 'PASSED' : 'PENDING'),
      ownerConfirmed:
        latestMoveOut?.ownerConfirmed ?? storeRefund.status === 'APPROVED',
    };
  }

  return {
    agreementId: latestMoveOut?.agreementId ?? '',
    propertyTitle,
    securityDeposit,
    refundStatus: latestMoveOut?.refundStatus ?? 'HELD_IN_ESCROW',
    refundAmount: latestMoveOut?.refundAmount ?? null,
    refundReference: latestMoveOut?.refundReference ?? null,
    inspectionStatus: latestMoveOut?.inspectionStatus ?? 'PENDING',
    ownerConfirmed: latestMoveOut?.ownerConfirmed ?? false,
  };
}

export const tenantMoveService = {
  async getMoveManagement(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MoveManagementOverviewDto>> {
    if (!useMock) {
      return backendApiClient.get<MoveManagementOverviewDto>(
        '/tenant/move-management',
        { bypassMockGuard: true },
      );
    }

    const tenantId = useAuthStore.getState().currentUser?.id ?? 'tenant-001';
    const store = usePropertyStore.getState();
    const leases: MoveLeaseOption[] = store.rentalAgreements
      .filter((a) => a.status !== 'EXPIRED')
      .map((a) => ({
        id: a.id,
        propertyId: a.propertyId,
        propertyTitle: a.propertyTitle,
        propertyAddress: a.propertyAddress,
        ownerId: a.ownerId,
        ownerName: a.ownerName,
        startDate: a.startDate,
        endDate: a.endDate,
        securityDeposit: a.securityDeposit,
        status: a.status,
      }));

    const records = readJsonArray<TenancyMoveRecordDto>(
      `${MOVE_STORAGE_PREFIX}${tenantId}`,
    );
    const activities = readJsonArray<MoveActivityEntry>(
      `${ACTIVITY_STORAGE_PREFIX}${tenantId}`,
    );

    const primaryLease = leases[0] ?? null;
    const moveInRecord = records.find((r) => r.moveType === 'MOVE_IN') ?? null;
    const activeMoveOutRequest =
      records.find(
        (r) =>
          r.moveType === 'MOVE_OUT' &&
          ACTIVE_MOVE_OUT_STATUSES.includes(r.status),
      ) ?? null;
    const latestMoveOut = records.find((r) => r.moveType === 'MOVE_OUT') ?? null;

    const refundSummary = primaryLease
      ? {
          ...resolveAuthorizedRefundFromStore(
            tenantId,
            primaryLease.propertyTitle,
            primaryLease.securityDeposit,
            latestMoveOut,
          ),
          agreementId: primaryLease.id,
        }
      : null;

    return {
      success: true,
      data: {
        leases,
        moveInRecord,
        activeMoveOutRequest,
        refundSummary,
        activities,
      },
      source: 'MOCK',
    };
  },

  async submitMoveIn(
    values: SubmitMoveInValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TenancyMoveRecordDto>> {
    const parsed = submitMoveInSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid move-in checklist input',
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<TenancyMoveRecordDto>(
        '/tenant/move-in',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const user = useAuthStore.getState().currentUser;
    const tenantId = user?.id ?? 'tenant-001';
    const lease = usePropertyStore
      .getState()
      .rentalAgreements.find((a) => a.id === parsed.data.agreementId);

    if (!lease || lease.status === 'EXPIRED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Move-in checklist can only be submitted for active tenancies.',
        source: 'MOCK',
      };
    }

    if (
      parsed.data.moveInDate < lease.startDate ||
      parsed.data.moveInDate > lease.endDate
    ) {
      return {
        success: false,
        statusCode: 400,
        error: 'Move-in date must fall within the rental agreement start and end dates.',
        source: 'MOCK',
      };
    }

    const records = readJsonArray<TenancyMoveRecordDto>(
      `${MOVE_STORAGE_PREFIX}${tenantId}`,
    );
    if (
      records.some(
        (r) => r.agreementId === lease.id && r.moveType === 'MOVE_IN',
      )
    ) {
      return {
        success: false,
        statusCode: 409,
        error: 'Move-in checklist has already been submitted for this tenancy.',
        source: 'MOCK',
      };
    }

    const now = new Date().toISOString();
    const record: TenancyMoveRecordDto = {
      id: `mov-in-${Date.now()}`,
      agreementId: lease.id,
      propertyId: lease.propertyId,
      propertyTitle: lease.propertyTitle,
      propertyAddress: lease.propertyAddress,
      propertyCity: '',
      tenantId,
      tenantName: user?.name ?? lease.tenantName,
      ownerId: lease.ownerId,
      ownerName: lease.ownerName,
      moveType: 'MOVE_IN',
      moveDate: parsed.data.moveInDate,
      keyHandoverConfirmed: true,
      electricityMeterReading: parsed.data.electricityMeterReading,
      waterMeterReading: parsed.data.waterMeterReading,
      checklistItems: parsed.data.checklistItems,
      reason: '',
      notes: parsed.data.notes ?? '',
      inspectionStatus: 'PASSED',
      ownerConfirmed: true,
      ownerConfirmedAt: now,
      depositAmount: lease.securityDeposit,
      refundStatus: 'HELD_IN_ESCROW',
      refundAmount: null,
      refundReference: null,
      status: 'COMPLETED',
      createdAt: now,
      updatedAt: now,
    };

    writeJsonArray(`${MOVE_STORAGE_PREFIX}${tenantId}`, [record, ...records]);
    const activities = readJsonArray<MoveActivityEntry>(
      `${ACTIVITY_STORAGE_PREFIX}${tenantId}`,
    );
    writeJsonArray(`${ACTIVITY_STORAGE_PREFIX}${tenantId}`, [
      {
        id: `act-${Date.now()}`,
        entityId: record.id,
        action: 'TENANT_MOVE_IN_SUBMITTED',
        createdAt: now,
        metadata: { propertyTitle: lease.propertyTitle },
      },
      ...activities,
    ]);

    return {
      success: true,
      statusCode: 201,
      message: 'Move-in checklist & utility meter readings saved.',
      data: record,
      source: 'MOCK',
    };
  },

  async submitMoveOut(
    values: SubmitMoveOutValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TenancyMoveRecordDto>> {
    const parsed = submitMoveOutSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid move-out request input',
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<TenancyMoveRecordDto>(
        '/tenant/move-out',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    if (parsed.data.preferredMoveOutDate < todayIso) {
      return {
        success: false,
        statusCode: 400,
        error: 'Preferred move-out date cannot be in the past.',
        source: 'MOCK',
      };
    }

    const user = useAuthStore.getState().currentUser;
    const tenantId = user?.id ?? 'tenant-001';
    const lease = usePropertyStore
      .getState()
      .rentalAgreements.find((a) => a.id === parsed.data.agreementId);

    if (!lease || lease.status === 'EXPIRED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Move-out requests can only be submitted for active tenancies.',
        source: 'MOCK',
      };
    }

    const records = readJsonArray<TenancyMoveRecordDto>(
      `${MOVE_STORAGE_PREFIX}${tenantId}`,
    );
    if (
      records.some(
        (r) =>
          r.agreementId === lease.id &&
          r.moveType === 'MOVE_OUT' &&
          ACTIVE_MOVE_OUT_STATUSES.includes(r.status),
      )
    ) {
      return {
        success: false,
        statusCode: 409,
        error: 'You already have an active move-out request for this tenancy.',
        source: 'MOCK',
      };
    }

    const now = new Date().toISOString();
    const record: TenancyMoveRecordDto = {
      id: `mov-out-${Date.now()}`,
      agreementId: lease.id,
      propertyId: lease.propertyId,
      propertyTitle: lease.propertyTitle,
      propertyAddress: lease.propertyAddress,
      propertyCity: '',
      tenantId,
      tenantName: user?.name ?? lease.tenantName,
      ownerId: lease.ownerId,
      ownerName: lease.ownerName,
      moveType: 'MOVE_OUT',
      moveDate: parsed.data.preferredMoveOutDate,
      keyHandoverConfirmed: false,
      electricityMeterReading: parsed.data.electricityMeterReading ?? null,
      waterMeterReading: parsed.data.waterMeterReading ?? null,
      checklistItems: [],
      reason: parsed.data.reason.trim(),
      notes: '',
      inspectionStatus: 'PENDING',
      ownerConfirmed: false,
      ownerConfirmedAt: null,
      depositAmount: lease.securityDeposit,
      refundStatus: 'PENDING_SETTLEMENT',
      refundAmount: null,
      refundReference: null,
      status: 'INSPECTION_PENDING',
      createdAt: now,
      updatedAt: now,
    };

    writeJsonArray(`${MOVE_STORAGE_PREFIX}${tenantId}`, [record, ...records]);
    const activities = readJsonArray<MoveActivityEntry>(
      `${ACTIVITY_STORAGE_PREFIX}${tenantId}`,
    );
    writeJsonArray(`${ACTIVITY_STORAGE_PREFIX}${tenantId}`, [
      {
        id: `act-${Date.now()}`,
        entityId: record.id,
        action: 'TENANT_MOVE_OUT_REQUESTED',
        createdAt: now,
        metadata: { preferredMoveOutDate: parsed.data.preferredMoveOutDate },
      },
      ...activities,
    ]);

    return {
      success: true,
      statusCode: 201,
      message: 'Move-out request sent; pending owner inspection & confirmation.',
      data: record,
      source: 'MOCK',
    };
  },

  async getMoveHistory(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MoveHistoryPayload>> {
    if (!useMock) {
      return backendApiClient.get<MoveHistoryPayload>('/tenant/move-history', {
        bypassMockGuard: true,
      });
    }

    const tenantId = useAuthStore.getState().currentUser?.id ?? 'tenant-001';
    const items = readJsonArray<TenancyMoveRecordDto>(
      `${MOVE_STORAGE_PREFIX}${tenantId}`,
    );
    const activities = readJsonArray<MoveActivityEntry>(
      `${ACTIVITY_STORAGE_PREFIX}${tenantId}`,
    );

    return {
      success: true,
      data: {
        items,
        count: items.length,
        activities,
      },
      source: 'MOCK',
    };
  },
};
