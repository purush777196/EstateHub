import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePreferenceStore } from '@/store/preferenceStore';
import type { FurnishingType, PropertyCategory } from '@/types';

export const buyerProfileFormSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(150),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d\s()-]{7,25}$/, 'Enter a valid phone number'),
    city: z.string().trim().min(2, 'City is required').max(100),
    address: z.string().trim().min(4, 'Address must be at least 4 characters').max(500),
    preferredPropertyType: z.enum([
      'ALL',
      'APARTMENT',
      'INDEPENDENT_HOUSE',
      'VILLA',
      'RESIDENTIAL_PLOT',
      'AGRICULTURAL_LAND',
      'OFFICE_SPACE',
      'WAREHOUSE',
    ]),
    preferredLocation: z.string().trim().min(2, 'Preferred location is required').max(150),
    budgetMin: z.coerce.number().min(0, 'Minimum budget cannot be negative'),
    budgetMax: z.coerce.number().min(0, 'Maximum budget cannot be negative'),
    preferredBedrooms: z.coerce.number().int().min(0).max(10),
    preferredFurnishing: z.enum(['ANY', 'UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED']),
  })
  .refine((data) => data.budgetMax >= data.budgetMin, {
    message: 'Maximum budget must be greater than or equal to minimum budget',
    path: ['budgetMax'],
  });

export type BuyerProfileFormValues = z.infer<typeof buyerProfileFormSchema>;

export interface BuyerProfileDto extends BuyerProfileFormValues {
  userId: string;
  email: string;
}

export const buyerProfileService = {
  async getProfile(): Promise<ApiResponse<BuyerProfileDto>> {
    if (!ENV_CONFIG.useMockApi) {
      return backendApiClient.get<BuyerProfileDto>('/buyer/profile');
    }

    const user = useAuthStore.getState().currentUser;
    const prefs = usePreferenceStore.getState();
    return {
      success: true,
      source: 'MOCK',
      data: {
        userId: user?.id ?? 'buyer-001',
        email: user?.email ?? 'buyer@estatehub.demo',
        fullName: user?.name ?? 'Aarav Reddy',
        phone: user?.phone ?? '+91 98480 12345',
        city: user?.city ?? 'Vijayawada',
        address: prefs.address,
        preferredPropertyType: prefs.preferredPropertyType,
        preferredLocation: prefs.preferredLocation,
        budgetMin: prefs.budgetMin,
        budgetMax: prefs.budgetMax,
        preferredBedrooms: prefs.preferredBedrooms,
        preferredFurnishing: prefs.preferredFurnishing,
      },
    };
  },

  async updateProfile(values: BuyerProfileFormValues): Promise<ApiResponse<BuyerProfileDto>> {
    if (!ENV_CONFIG.useMockApi) {
      const payload = {
        ...values,
        preferredPropertyType:
          values.preferredPropertyType === 'ALL' ? null : (values.preferredPropertyType as PropertyCategory),
      };
      return backendApiClient.put<BuyerProfileDto>('/buyer/profile', payload);
    }

    useAuthStore.getState().updateCurrentUser({
      name: values.fullName,
      phone: values.phone,
      city: values.city,
    });
    usePreferenceStore.getState().setBuyerProfilePreferences({
      address: values.address,
      preferredPropertyType: values.preferredPropertyType as PropertyCategory | 'ALL',
      preferredLocation: values.preferredLocation,
      budgetMin: values.budgetMin,
      budgetMax: values.budgetMax,
      preferredBedrooms: values.preferredBedrooms,
      preferredFurnishing: values.preferredFurnishing as FurnishingType | 'ANY',
    });

    const user = useAuthStore.getState().currentUser;
    return {
      success: true,
      source: 'MOCK',
      message: 'Buyer profile & preferences saved (Simulated).',
      data: {
        userId: user?.id ?? 'buyer-001',
        email: user?.email ?? 'buyer@estatehub.demo',
        ...values,
      },
    };
  },
};
