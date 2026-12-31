import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MaintenanceRequest, MaintenanceStatus } from '@/types';

export const MAX_MAINTENANCE_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_MAINTENANCE_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAINTENANCE_CATEGORY_OPTIONS = [
  { value: 'PLUMBING', label: 'Plumbing' },
  { value: 'ELECTRICAL', label: 'Electrical' },
  { value: 'CLEANING', label: 'Cleaning' },
  { value: 'REPAIRS', label: 'Repairs' },
  { value: 'OTHER', label: 'Other' },
] as const;

export const MAINTENANCE_PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
] as const;

export const createMaintenanceFormSchema = z.object({
  agreementId: z.string().trim().min(1, 'Active rental agreement is required'),
  title: z
    .string()
    .trim()
    .min(4, 'Title must be at least 4 characters')
    .max(180, 'Title cannot exceed 180 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(2000, 'Description cannot exceed 2000 characters'),
  category: z.enum(['PLUMBING', 'ELECTRICAL', 'CLEANING', 'REPAIRS', 'OTHER']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  attachmentBase64: z.string().optional(),
  attachmentName: z.string().optional(),
});

export type CreateMaintenanceFormValues = z.infer<
  typeof createMaintenanceFormSchema
>;

export interface TenantMaintenanceListPayload {
  items: MaintenanceRequest[];
  count: number;
}

export function validateMaintenanceImageFile(file: File): string | null {
  if (
    !ALLOWED_MAINTENANCE_IMAGE_TYPES.includes(
      file.type as (typeof ALLOWED_MAINTENANCE_IMAGE_TYPES)[number],
    )
  ) {
    return 'Select a JPG, PNG, or WebP image attachment.';
  }
  if (file.size <= 0) {
    return 'Selected image file is empty.';
  }
  if (file.size > MAX_MAINTENANCE_IMAGE_BYTES) {
    return 'Image attachment must be 5 MB or smaller.';
  }
  return null;
}

export const tenantMaintenanceService = {
  async listRequests(
    params: { status?: 'ALL' | MaintenanceStatus; search?: string } = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TenantMaintenanceListPayload>> {
    if (!useMock) {
      const qs = new URLSearchParams();
      if (params.status && params.status !== 'ALL') {
        qs.set('status', params.status);
      }
      if (params.search?.trim()) {
        qs.set('search', params.search.trim());
      }
      const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
      return backendApiClient.get<TenantMaintenanceListPayload>(
        `/tenant/maintenance${querySuffix}`,
        { bypassMockGuard: true },
      );
    }

    const items = usePropertyStore.getState().maintenanceRequests;
    const q = params.search?.trim().toLowerCase() ?? '';
    const filtered = items.filter((item) => {
      if (params.status && params.status !== 'ALL' && item.status !== params.status) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.propertyTitle.toLowerCase().includes(q) ||
        (item.assignedVendor ?? '').toLowerCase().includes(q)
      );
    });

    return {
      success: true,
      data: { items: filtered, count: filtered.length },
      source: 'MOCK',
    };
  },

  async createRequest(
    values: CreateMaintenanceFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MaintenanceRequest>> {
    const parsed = createMaintenanceFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid maintenance request input',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<MaintenanceRequest>(
        '/tenant/maintenance',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const store = usePropertyStore.getState();
    const user = useAuthStore.getState().currentUser;
    const activeAgreement = store.rentalAgreements.find(
      (a) => a.id === parsed.data.agreementId && a.status !== 'EXPIRED',
    );

    if (!activeAgreement) {
      return {
        success: false,
        statusCode: 400,
        error: 'Maintenance requests can only be submitted for active tenancies.',
        source: 'MOCK',
      };
    }

    const res = store.createMaintenanceRequest({
      propertyId: activeAgreement.propertyId,
      tenantId: user?.id ?? activeAgreement.tenantId,
      tenantName: user?.name ?? activeAgreement.tenantName,
      category: parsed.data.category,
      priority: parsed.data.priority,
      title: parsed.data.title,
      description: parsed.data.description,
    });

    if (!res.ok || !res.data) {
      return {
        success: false,
        statusCode: 400,
        error: res.message,
        source: 'MOCK',
      };
    }

    const created = res.data as MaintenanceRequest;
    const enriched: MaintenanceRequest = {
      ...created,
      agreementId: activeAgreement.id,
      ownerId: activeAgreement.ownerId,
      ownerName: activeAgreement.ownerName,
      attachmentUrl: parsed.data.attachmentBase64 ?? null,
      attachmentName: parsed.data.attachmentName ?? null,
    };

    if (parsed.data.attachmentBase64 || enriched.agreementId) {
      usePropertyStore.setState((s) => ({
        maintenanceRequests: s.maintenanceRequests.map((m) =>
          m.id === created.id ? enriched : m,
        ),
      }));
    }

    return {
      success: true,
      statusCode: 201,
      message: `Maintenance request raised with ${activeAgreement.ownerName}.`,
      data: enriched,
      source: 'MOCK',
    };
  },

  async getRequestDetails(
    requestId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MaintenanceRequest>> {
    if (!useMock) {
      return backendApiClient.get<MaintenanceRequest>(
        `/tenant/maintenance/${requestId}`,
        { bypassMockGuard: true },
      );
    }

    const found = usePropertyStore
      .getState()
      .maintenanceRequests.find((m) => m.id === requestId);
    if (!found) {
      return {
        success: false,
        statusCode: 404,
        error: 'Maintenance request not found.',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      data: found,
      source: 'MOCK',
    };
  },
};
