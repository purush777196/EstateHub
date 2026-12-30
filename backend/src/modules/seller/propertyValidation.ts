import { z } from 'zod';

const amount = (maximum: number) => z.number().finite().positive().max(maximum)
  .refine(value => Number(value.toFixed(2)) === value, 'Use at most two decimal places');

export const propertySchema = z.object({
  title: z.string().trim().min(4).max(200),
  description: z.string().trim().min(10).max(5000),
  category: z.enum(['APARTMENT', 'VILLA', 'INDEPENDENT_HOUSE', 'RESIDENTIAL_PLOT',
    'AGRICULTURAL_LAND', 'COMMERCIAL', 'OFFICE', 'WAREHOUSE']),
  listingType: z.enum(['SALE', 'RENT']),
  price: amount(9999999999999.99),
  builtUpArea: amount(99999999.99),
  bedrooms: z.number().int().min(0).max(100),
  bathrooms: z.number().int().min(0).max(100),
  addressLine: z.string().trim().min(4).max(500),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a six-digit PIN code'),
  furnishing: z.enum(['UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED']),
  amenities: z.array(z.string().trim().min(1).max(100)).max(40)
    .refine(items => new Set(items.map(item => item.toLowerCase())).size === items.length,
      'Remove duplicate amenities'),
}).strict();

export type PropertyInput = z.infer<typeof propertySchema>;
