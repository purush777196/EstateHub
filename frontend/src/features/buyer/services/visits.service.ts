import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { PropertyVisit, VisitStatus } from '@/types';
import { canTransitionVisit } from '@/utils';

export const AVAILABLE_VISIT_SLOTS = [
  '09:30 AM',
  '10:30 AM',
  '11:00 AM',
  '12:00 PM',
  '02:30 PM',
  '04:00 PM',
  '05:30 PM',
] as const;

export type VisitTimeSlot = (typeof AVAILABLE_VISIT_SLOTS)[number];

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isPastVisitDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return true;
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateStr) {
    return true;
  }
  return dateStr < getTodayIsoDate();
}

export const scheduleVisitFormSchema = z.object({
  propertyId: z.string().trim().min(1, 'Please select a property'),
  scheduledDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a valid visit date')
    .refine((val) => !isPastVisitDate(val), 'Visit date cannot be in the past'),
  timeSlot: z.enum(AVAILABLE_VISIT_SLOTS, {
    errorMap: () => ({ message: 'Select an available time slot' }),
  }),
  visitType: z.enum(['IN_PERSON', 'VIRTUAL']).default('IN_PERSON'),
  notes: z.string().trim().max(500).optional(),
});

export const rescheduleVisitFormSchema = z.object({
  scheduledDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a valid visit date')
    .refine((val) => !isPastVisitDate(val), 'Visit date cannot be in the past'),
  timeSlot: z.enum(AVAILABLE_VISIT_SLOTS, {
    errorMap: () => ({ message: 'Select an available time slot' }),
  }),
  notes: z.string().trim().max(500).optional(),
});

export type ScheduleVisitInput = z.infer<typeof scheduleVisitFormSchema>;
export type RescheduleVisitInput = z.infer<typeof rescheduleVisitFormSchema>;

export interface BuyerVisitRecord extends PropertyVisit {
  hostRole?: 'AGENT' | 'SELLER';
  requiresConfirmation?: boolean;
}

export interface VisitsListPayload {
  items: BuyerVisitRecord[];
  count: number;
}

const ACTIVE_VISIT_STATUSES: VisitStatus[] = ['REQUESTED', 'CONFIRMED', 'RESCHEDULED'];

export function isEligibleToCancelVisit(status: VisitStatus): boolean {
  return ACTIVE_VISIT_STATUSES.includes(status);
}

export function isEligibleToRescheduleVisit(status: VisitStatus): boolean {
  return status === 'REQUESTED' || status === 'CONFIRMED';
}

export function mapStoreVisit(visit: PropertyVisit): BuyerVisitRecord {
  const prop = usePropertyStore.getState().properties.find((p) => p.id === visit.propertyId);
  const hostRole: 'AGENT' | 'SELLER' = prop?.agentId === visit.hostId ? 'AGENT' : 'SELLER';
  return {
    ...visit,
    hostName: visit.hostName,
    hostRole,
    requiresConfirmation: visit.status === 'REQUESTED' || visit.status === 'RESCHEDULED',
  };
}

export const visitsService = {
  async listVisits(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<VisitsListPayload>> {
    if (!useMock) {
      return backendApiClient.get<VisitsListPayload>('/buyer/visits', {
        bypassMockGuard: true,
      });
    }

    const items = usePropertyStore.getState().visits.map(mapStoreVisit);
    return {
      success: true,
      data: {
        items,
        count: items.length,
      },
      source: 'MOCK',
    };
  },

  async scheduleVisit(
    input: ScheduleVisitInput,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerVisitRecord>> {
    const parsed = scheduleVisitFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid visit booking input',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<BuyerVisitRecord>('/buyer/visits', parsed.data, {
        bypassMockGuard: true,
      });
    }

    const user = useAuthStore.getState().currentUser;
    const buyerId = user?.id ?? 'buyer-001';
    const store = usePropertyStore.getState();

    const overlapping = store.visits.find(
      (v) =>
        ACTIVE_VISIT_STATUSES.includes(v.status) &&
        ((v.scheduledDate === parsed.data.scheduledDate && v.timeSlot === parsed.data.timeSlot) ||
          (v.original?.scheduledDate === parsed.data.scheduledDate && v.original.timeSlot === parsed.data.timeSlot)) &&
        (v.propertyId === parsed.data.propertyId || v.buyerId === buyerId),
    );

    if (overlapping) {
      return {
        success: false,
        statusCode: 409,
        error: 'Selected date and time slot overlaps with an existing active visit booking.',
        source: 'MOCK',
      };
    }

    const res = store.scheduleVisit({
      propertyId: parsed.data.propertyId,
      buyerId,
      buyerName: user?.name ?? 'Demo Buyer',
      scheduledDate: parsed.data.scheduledDate,
      timeSlot: parsed.data.timeSlot,
      visitType: parsed.data.visitType,
      notes: parsed.data.notes,
    });

    if (!res.ok || !res.data) {
      return {
        success: false,
        statusCode: 404,
        error: res.message,
        source: 'MOCK',
      };
    }

    return {
      success: true,
      statusCode: 201,
      message: 'Visit requested! Awaiting seller or agent confirmation.',
      data: mapStoreVisit(res.data),
      source: 'MOCK',
    };
  },

  async rescheduleVisit(
    visitId: string,
    input: RescheduleVisitInput,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerVisitRecord>> {
    const parsed = rescheduleVisitFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid reschedule input',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.patch<BuyerVisitRecord>(
        `/buyer/visits/${encodeURIComponent(visitId)}/reschedule`,
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const store = usePropertyStore.getState();
    const existing = store.visits.find((v) => v.id === visitId);
    if (!existing) {
      return {
        success: false,
        statusCode: 404,
        error: 'Visit record not found.',
        source: 'MOCK',
      };
    }

    if (!canTransitionVisit(existing.status, 'RESCHEDULED')) {
      return {
        success: false,
        statusCode: 400,
        error: `Cannot reschedule a visit with status ${existing.status}.`,
        source: 'MOCK',
      };
    }

    const overlapping = store.visits.find(
      (v) =>
        v.id !== visitId &&
        ACTIVE_VISIT_STATUSES.includes(v.status) &&
        ((v.scheduledDate === parsed.data.scheduledDate && v.timeSlot === parsed.data.timeSlot) ||
          (v.original?.scheduledDate === parsed.data.scheduledDate && v.original.timeSlot === parsed.data.timeSlot)) &&
        (v.propertyId === existing.propertyId || v.buyerId === existing.buyerId),
    );

    if (overlapping) {
      return {
        success: false,
        statusCode: 409,
        error: 'Selected reschedule slot overlaps with an existing active visit.',
        source: 'MOCK',
      };
    }

    const updated: PropertyVisit = {
      ...existing,
      original: {
        scheduledDate: existing.scheduledDate, timeSlot: existing.timeSlot,
        status: existing.status === 'CONFIRMED' ? 'CONFIRMED' : 'REQUESTED', notes: existing.notes,
      },
      sellerDecision: undefined,
      scheduledDate: parsed.data.scheduledDate,
      timeSlot: parsed.data.timeSlot,
      status: 'RESCHEDULED',
      notes: parsed.data.notes ?? existing.notes,
    };

    usePropertyStore.setState((s) => ({
      visits: s.visits.map((v) => (v.id === visitId ? updated : v)),
    }));

    return {
      success: true,
      statusCode: 200,
      message: 'Visit rescheduled and awaiting seller or agent confirmation.',
      data: mapStoreVisit(updated),
      source: 'MOCK',
    };
  },

  async cancelVisit(
    visitId: string,
    reason?: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerVisitRecord>> {
    if (!useMock) {
      return backendApiClient.patch<BuyerVisitRecord>(
        `/buyer/visits/${encodeURIComponent(visitId)}/cancel`,
        { reason },
        { bypassMockGuard: true },
      );
    }

    const res = usePropertyStore
      .getState()
      .transitionVisitStatus(visitId, 'CANCELLED', reason);

    if (!res.ok || !res.data) {
      return {
        success: false,
        statusCode: 400,
        error: res.message,
        source: 'MOCK',
      };
    }

    return {
      success: true,
      statusCode: 200,
      message: 'Property visit cancelled.',
      data: mapStoreVisit(res.data),
      source: 'MOCK',
    };
  },
};
