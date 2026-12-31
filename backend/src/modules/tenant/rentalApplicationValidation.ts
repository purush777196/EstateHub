import { z } from 'zod';

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isValidFutureOrTodayDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateStr) {
    return false;
  }
  return dateStr >= getTodayIsoDate();
}

export const createRentalApplicationSchema = z.object({
  propertyId: z.string().trim().uuid('Valid rental property ID is required'),
  applicantName: z
    .string()
    .trim()
    .min(2, 'Applicant full name must be at least 2 characters')
    .max(150),
  applicantPhone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{7,25}$/, 'Enter a valid phone number'),
  employmentInfo: z
    .string()
    .trim()
    .min(2, 'Employment / occupation details are required')
    .max(300),
  moveInDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Move-in date must be in YYYY-MM-DD format')
    .refine(isValidFutureOrTodayDate, 'Preferred move-in date cannot be in the past'),
  leaseDurationMonths: z.coerce
    .number({ invalid_type_error: 'Rental duration must be a number' })
    .int('Rental duration must be a whole number of months')
    .min(1, 'Minimum rental duration is 1 month')
    .max(60, 'Maximum rental duration is 60 months'),
  occupantsCount: z.coerce
    .number({ invalid_type_error: 'Number of occupants must be a number' })
    .int('Number of occupants must be a whole number')
    .min(1, 'At least 1 occupant is required')
    .max(20, 'Maximum occupants cannot exceed 20'),
  message: z
    .string()
    .trim()
    .max(1000, 'Message to property owner cannot exceed 1000 characters')
    .optional(),
});

export type CreateRentalApplicationInput = z.infer<typeof createRentalApplicationSchema>;
