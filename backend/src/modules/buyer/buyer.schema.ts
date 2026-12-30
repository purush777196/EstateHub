import { PropertyCategory } from '@prisma/client';
import { z } from 'zod';

const categoryInputSchema = z
  .enum([
    'ALL',
    'APARTMENT',
    'VILLA',
    'INDEPENDENT_HOUSE',
    'RESIDENTIAL_PLOT',
    'AGRICULTURAL_LAND',
    'COMMERCIAL',
    'OFFICE',
    'OFFICE_SPACE',
    'WAREHOUSE',
  ])
  .nullable()
  .optional()
  .transform((val): PropertyCategory | null => {
    if (!val || val === 'ALL') return null;
    if (val === 'OFFICE_SPACE') return PropertyCategory.OFFICE;
    return val as PropertyCategory;
  });

export const updateBuyerProfileSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(150),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d\s()-]{7,25}$/, 'Enter a valid phone number'),
    city: z.string().trim().min(2, 'City is required').max(100),
    address: z.string().trim().min(4, 'Address must be at least 4 characters').max(500),
    preferredPropertyType: categoryInputSchema,
    preferredLocation: z.string().trim().min(2, 'Preferred location is required').max(150),
    budgetMin: z.number().min(0, 'Minimum budget cannot be negative'),
    budgetMax: z.number().min(0, 'Maximum budget cannot be negative'),
    preferredBedrooms: z.number().int().min(0).max(10),
    preferredFurnishing: z.enum(['ANY', 'UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED']),
  })
  .refine((data) => data.budgetMax >= data.budgetMin, {
    message: 'Maximum budget must be greater than or equal to minimum budget',
    path: ['budgetMax'],
  });

export type UpdateBuyerProfileInput = z.infer<typeof updateBuyerProfileSchema>;
