import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import {
  rentalApplicationService,
  type TenantRentalApplicationDto,
} from '@/features/tenant/services/rentalApplication.service';
import { usePropertyStore } from '@/store/propertyStore';
import type {
  RentalApplication,
  RentalApplicationStatus,
  RentalApplicationTimelineEvent,
} from '@/types';

export interface RentalApplicationDetailsDto
  extends Omit<TenantRentalApplicationDto, 'rejectionReason' | 'timeline'> {
  submittedAt: string;
  lastUpdatedAt: string;
  canWithdraw: boolean;
  rejectionReason: string | null;
  timeline: RentalApplicationTimelineEvent[];
}

export interface TrackedApplicationsPayload {
  items: RentalApplicationDetailsDto[];
  count: number;
}

export const WITHDRAWABLE_APPLICATION_STATUSES: RentalApplicationStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
];

export function isApplicationWithdrawable(status: RentalApplicationStatus): boolean {
  return WITHDRAWABLE_APPLICATION_STATUSES.includes(status);
}

const DEFAULT_REJECTION_REASON =
  'Owner selected another applicant matching immediate occupancy requirements.';

function buildFallbackTimeline(
  app: TenantRentalApplicationDto,
  rejectionReason: string | null,
): RentalApplicationTimelineEvent[] {
  if (app.timeline && app.timeline.length > 0) {
    return app.timeline;
  }

  const submittedAt = app.createdAt;
  const updatedAt = app.updatedAt ?? app.createdAt;
  const events: RentalApplicationTimelineEvent[] = [
    {
      id: `submitted-${app.id}`,
      status: 'SUBMITTED',
      action: 'Application Submitted',
      actor: app.tenantName,
      date: submittedAt,
      note: app.notes ?? app.message,
    },
  ];

  if (
    app.status === 'UNDER_REVIEW' ||
    app.status === 'APPROVED' ||
    app.status === 'REJECTED'
  ) {
    events.push({
      id: `review-${app.id}`,
      status: 'UNDER_REVIEW',
      action: 'Moved to Under Review',
      actor: app.ownerName,
      date: updatedAt,
    });
  }

  if (app.status === 'APPROVED') {
    events.push({
      id: `approved-${app.id}`,
      status: 'APPROVED',
      action: 'Application Approved',
      actor: app.ownerName,
      date: updatedAt,
      note: 'Owner approved your rental application.',
    });
  } else if (app.status === 'REJECTED') {
    events.push({
      id: `rejected-${app.id}`,
      status: 'REJECTED',
      action: 'Application Rejected',
      actor: app.ownerName,
      date: updatedAt,
      note: rejectionReason ?? undefined,
    });
  } else if (app.status === 'WITHDRAWN') {
    events.push({
      id: `withdrawn-${app.id}`,
      status: 'WITHDRAWN',
      action: 'Application Withdrawn',
      actor: app.tenantName,
      date: updatedAt,
    });
  }

  return events;
}

function normalizeTrackedApplication(
  app:
    | TenantRentalApplicationDto
    | (Omit<TenantRentalApplicationDto, 'rejectionReason' | 'timeline'> &
        Partial<RentalApplicationDetailsDto>),
): RentalApplicationDetailsDto {
  const rejectionReason =
    app.status === 'REJECTED'
      ? app.rejectionReason ?? DEFAULT_REJECTION_REASON
      : null;
  const submittedAt =
    'submittedAt' in app && app.submittedAt ? app.submittedAt : app.createdAt;
  const lastUpdatedAt =
    'lastUpdatedAt' in app && app.lastUpdatedAt
      ? app.lastUpdatedAt
      : app.updatedAt ?? app.createdAt;

  return {
    ...app,
    submittedAt,
    lastUpdatedAt,
    rejectionReason,
    canWithdraw:
      'canWithdraw' in app && typeof app.canWithdraw === 'boolean'
        ? app.canWithdraw
        : isApplicationWithdrawable(app.status),
    timeline: buildFallbackTimeline(
      { ...app, rejectionReason: rejectionReason ?? undefined },
      rejectionReason,
    ),
  };
}

export const applicationStatusService = {
  async listApplications(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TrackedApplicationsPayload>> {
    const res = await rentalApplicationService.listApplications(useMock);
    if (!res.success || !res.data) {
      return {
        success: false,
        statusCode: res.statusCode,
        error: res.error,
        errors: res.errors,
        source: res.source,
      };
    }

    const items = res.data.items.map(normalizeTrackedApplication);
    return {
      success: true,
      data: {
        items,
        count: items.length,
      },
      source: res.source,
    };
  },

  async getApplicationDetails(
    applicationId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<RentalApplicationDetailsDto>> {
    if (!useMock) {
      const res = await backendApiClient.get<RentalApplicationDetailsDto>(
        `/tenant/applications/${applicationId}`,
        { bypassMockGuard: true },
      );

      if (!res.success || !res.data) {
        return res;
      }

      return {
        ...res,
        data: normalizeTrackedApplication(res.data),
      };
    }

    const found = usePropertyStore
      .getState()
      .rentalApplications.find((app) => app.id === applicationId);

    if (!found) {
      return {
        success: false,
        statusCode: 404,
        error: 'Rental application not found.',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      data: normalizeTrackedApplication(found),
      source: 'MOCK',
    };
  },

  async withdrawApplication(
    applicationId: string,
    reason?: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<RentalApplicationDetailsDto>> {
    const trimmedReason = reason?.trim() || undefined;

    if (!useMock) {
      const res = await backendApiClient.patch<RentalApplicationDetailsDto>(
        `/tenant/applications/${applicationId}/withdraw`,
        trimmedReason ? { reason: trimmedReason } : {},
        { bypassMockGuard: true },
      );

      if (!res.success || !res.data) {
        return res;
      }

      return {
        ...res,
        data: normalizeTrackedApplication(res.data),
      };
    }

    const store = usePropertyStore.getState();
    const target = store.rentalApplications.find((app) => app.id === applicationId);

    if (!target) {
      return {
        success: false,
        statusCode: 404,
        error: 'Rental application not found.',
        source: 'MOCK',
      };
    }

    if (!isApplicationWithdrawable(target.status)) {
      return {
        success: false,
        statusCode: 400,
        error: `Applications with status ${target.status} cannot be withdrawn.`,
        source: 'MOCK',
      };
    }

    const result = store.transitionRentalApplication(applicationId, 'WITHDRAWN');
    if (!result.ok || !result.data) {
      return {
        success: false,
        statusCode: 400,
        error: result.message,
        source: 'MOCK',
      };
    }

    const updatedApp = result.data as RentalApplication;
    if (trimmedReason && updatedApp.timeline && updatedApp.timeline.length > 0) {
      const updatedTimeline = updatedApp.timeline.map((evt, idx, arr) =>
        idx === arr.length - 1 && evt.status === 'WITHDRAWN'
          ? { ...evt, note: trimmedReason }
          : evt,
      );
      usePropertyStore.setState((s) => ({
        rentalApplications: s.rentalApplications.map((a) =>
          a.id === applicationId ? { ...a, timeline: updatedTimeline } : a,
        ),
      }));
    }

    return this.getApplicationDetails(applicationId, true);
  },
};
