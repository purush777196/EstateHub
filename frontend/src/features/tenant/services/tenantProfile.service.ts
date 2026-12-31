import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';

export const tenantProfileFormSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(150),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d\s()-]{7,25}$/, 'Enter a valid phone number'),
    city: z.string().trim().min(2, 'Current city is required').max(100),
    address: z.string().trim().min(4, 'Current address must be at least 4 characters').max(500),
    occupation: z.string().trim().min(2, 'Occupation is required').max(120),
    employmentDetails: z
      .string()
      .trim()
      .min(2, 'Employment details are required')
      .max(300),
    preferredLocation: z
      .string()
      .trim()
      .min(2, 'Preferred rental location is required')
      .max(150),
    budgetMin: z.coerce.number().min(0, 'Minimum budget cannot be negative'),
    budgetMax: z.coerce.number().min(0, 'Maximum budget cannot be negative'),
    preferredPropertyType: z.enum([
      'ALL',
      'APARTMENT',
      'INDEPENDENT_HOUSE',
      'VILLA',
      'OFFICE_SPACE',
      'WAREHOUSE',
    ]),
    preferredFurnishing: z.enum(['ANY', 'UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED']),
    expectedMoveInDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected move-in date must be YYYY-MM-DD'),
  })
  .refine((data) => data.budgetMax >= data.budgetMin, {
    message: 'Maximum monthly budget must be greater than or equal to minimum budget',
    path: ['budgetMax'],
  });

export type TenantProfileFormValues = z.infer<typeof tenantProfileFormSchema>;

export interface TenantProfileDto extends TenantProfileFormValues {
  userId: string;
  email: string;
  completionPercent: number;
}

const STORAGE_KEY_PREFIX = 'estatehub-tenant-profile-';

export function calculateTenantProfileCompletion(
  values: TenantProfileFormValues,
): number {
  const checks = [
    values.fullName.trim().length >= 2,
    values.phone.trim().length >= 7,
    values.city.trim().length >= 2,
    values.address.trim().length >= 4,
    values.occupation.trim().length >= 2,
    values.employmentDetails.trim().length >= 2,
    values.preferredLocation.trim().length >= 2,
    values.budgetMax > 0 && values.budgetMax >= values.budgetMin,
    Boolean(values.preferredPropertyType),
    /^\d{4}-\d{2}-\d{2}$/.test(values.expectedMoveInDate),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

function toBackendCategory(
  cat: TenantProfileFormValues['preferredPropertyType'],
): string | null {
  if (cat === 'ALL') return null;
  if (cat === 'OFFICE_SPACE') return 'OFFICE';
  return cat;
}

function fromBackendCategory(
  cat: string | null | undefined,
): TenantProfileFormValues['preferredPropertyType'] {
  if (!cat) return 'ALL';
  if (cat === 'OFFICE' || cat === 'COMMERCIAL') return 'OFFICE_SPACE';
  return cat as TenantProfileFormValues['preferredPropertyType'];
}

function readStoredMockProfile(userId: string): TenantProfileDto | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return null;
    return JSON.parse(raw) as TenantProfileDto;
  } catch {
    return null;
  }
}

function writeStoredMockProfile(userId: string, dto: TenantProfileDto) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(dto));
  } catch {
    // Ignore storage quota issues
  }
}

export const tenantProfileService = {
  async getProfile(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TenantProfileDto>> {
    if (!useMock) {
      const res = await backendApiClient.get<
        TenantProfileDto & { preferredPropertyType: string | null }
      >('/tenant/profile', { bypassMockGuard: true });

      if (!res.success || !res.data) {
        return {
          success: false,
          statusCode: res.statusCode,
          error: res.error,
          errors: res.errors,
          source: 'API',
        };
      }

      const normalized: TenantProfileDto = {
        ...res.data,
        preferredPropertyType: fromBackendCategory(res.data.preferredPropertyType),
        completionPercent:
          typeof res.data.completionPercent === 'number'
            ? res.data.completionPercent
            : calculateTenantProfileCompletion({
                ...res.data,
                preferredPropertyType: fromBackendCategory(res.data.preferredPropertyType),
              }),
      };

      useAuthStore.getState().updateCurrentUser({
        name: normalized.fullName,
        phone: normalized.phone,
        city: normalized.city,
      });

      return {
        success: true,
        data: normalized,
        message: res.message,
        source: 'API',
      };
    }

    const user = useAuthStore.getState().currentUser;
    const userId = user?.id ?? 'tenant-001';
    const stored = readStoredMockProfile(userId);

    if (stored) {
      return {
        success: true,
        source: 'MOCK',
        data: {
          ...stored,
          completionPercent: calculateTenantProfileCompletion(stored),
        },
      };
    }

    const defaults: TenantProfileFormValues = {
      fullName: user?.name ?? 'Sneha Nair',
      phone: user?.phone ?? '+91 98490 55443',
      city: user?.city ?? 'Bengaluru',
      address: '27th Main, HSR Layout Sector 1, Bengaluru',
      occupation: 'Product Designer',
      employmentDetails: 'FinStack Technologies • Full-time',
      preferredLocation: user?.city ?? 'Bengaluru',
      budgetMin: 22000,
      budgetMax: 45000,
      preferredPropertyType: 'APARTMENT',
      preferredFurnishing: 'SEMI_FURNISHED',
      expectedMoveInDate: '2027-02-01',
    };

    return {
      success: true,
      source: 'MOCK',
      data: {
        userId,
        email: user?.email ?? 'tenant@estatehub.demo',
        ...defaults,
        completionPercent: calculateTenantProfileCompletion(defaults),
      },
    };
  },

  async updateProfile(
    values: TenantProfileFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TenantProfileDto>> {
    const parsed = tenantProfileFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid tenant profile fields',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      const payload = {
        ...parsed.data,
        preferredPropertyType: toBackendCategory(parsed.data.preferredPropertyType),
      };
      const res = await backendApiClient.put<
        TenantProfileDto & { preferredPropertyType: string | null }
      >('/tenant/profile', payload, { bypassMockGuard: true });

      if (!res.success || !res.data) {
        return {
          success: false,
          statusCode: res.statusCode,
          error: res.error,
          errors: res.errors,
          source: 'API',
        };
      }

      const normalized: TenantProfileDto = {
        ...res.data,
        preferredPropertyType: fromBackendCategory(res.data.preferredPropertyType),
        completionPercent:
          typeof res.data.completionPercent === 'number'
            ? res.data.completionPercent
            : calculateTenantProfileCompletion({
                ...res.data,
                preferredPropertyType: fromBackendCategory(res.data.preferredPropertyType),
              }),
      };

      useAuthStore.getState().updateCurrentUser({
        name: normalized.fullName,
        phone: normalized.phone,
        city: normalized.city,
      });

      return {
        success: true,
        data: normalized,
        message: res.message,
        source: 'API',
      };
    }

    const user = useAuthStore.getState().currentUser;
    const userId = user?.id ?? 'tenant-001';
    const dto: TenantProfileDto = {
      userId,
      email: user?.email ?? 'tenant@estatehub.demo',
      ...parsed.data,
      completionPercent: calculateTenantProfileCompletion(parsed.data),
    };

    writeStoredMockProfile(userId, dto);
    useAuthStore.getState().updateCurrentUser({
      name: dto.fullName,
      phone: dto.phone,
      city: dto.city,
    });

    return {
      success: true,
      source: 'MOCK',
      message: 'Tenant profile updated successfully.',
      data: dto,
    };
  },
};
