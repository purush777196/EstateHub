import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import {
  rentalApplicationFormSchema,
  type RentalApplicationFormValues,
} from '@/features/tenant/utils/rentalApplicationValidation';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { RentalApplication, RentalApplicationStatus } from '@/types';

export interface TenantRentalApplicationDto extends RentalApplication {
  tenantPhone?: string;
  message?: string;
}

export interface RentalApplicationsListPayload {
  items: TenantRentalApplicationDto[];
  count: number;
}

const ACTIVE_APPLICATION_STATUSES: RentalApplicationStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
];

export const rentalApplicationService = {
  async listApplications(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<RentalApplicationsListPayload>> {
    if (!useMock) {
      return backendApiClient.get<RentalApplicationsListPayload>(
        '/tenant/applications',
        { bypassMockGuard: true },
      );
    }

    const items = usePropertyStore.getState().rentalApplications;
    return {
      success: true,
      data: {
        items,
        count: items.length,
      },
      source: 'MOCK',
    };
  },

  async submitApplication(
    values: RentalApplicationFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TenantRentalApplicationDto>> {
    const parsed = rentalApplicationFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid rental application input',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<TenantRentalApplicationDto>(
        '/tenant/applications',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const user = useAuthStore.getState().currentUser;
    const tenantId = user?.id ?? 'tenant-001';
    const store = usePropertyStore.getState();

    const property = store.properties.find((p) => p.id === parsed.data.propertyId);
    if (!property) {
      return {
        success: false,
        statusCode: 404,
        error: 'Rental property not found.',
        source: 'MOCK',
      };
    }

    if (property.intent !== 'RENT' || property.listingStatus !== 'PUBLISHED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Applications can only be submitted for available published rental properties.',
        source: 'MOCK',
      };
    }

    const duplicateActive = store.rentalApplications.find(
      (app) =>
        app.propertyId === property.id &&
        app.tenantId === tenantId &&
        ACTIVE_APPLICATION_STATUSES.includes(app.status),
    );

    if (duplicateActive) {
      return {
        success: false,
        statusCode: 409,
        error: 'You already have an active rental application for this property.',
        source: 'MOCK',
      };
    }

    const res = store.submitRentalApplication({
      propertyId: property.id,
      tenantId,
      tenantName: parsed.data.applicantName,
      moveInDate: parsed.data.moveInDate,
      leaseDurationMonths: parsed.data.leaseDurationMonths,
      occupantsCount: parsed.data.occupantsCount,
      employmentInfo: parsed.data.employmentInfo,
      notes: parsed.data.message,
    });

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
      statusCode: 201,
      message: `Application submitted to owner ${property.ownerName}!`,
      data: {
        ...res.data,
        tenantPhone: parsed.data.applicantPhone,
        message: parsed.data.message,
      },
      source: 'MOCK',
    };
  },
};
