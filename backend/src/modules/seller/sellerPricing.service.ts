import { z } from 'zod';
import { editProperty, propertyHistory } from './propertyEdit.service.js';
import { propertySchema } from './propertyValidation.js';

export const pricingSchema = z.object({
  price: propertySchema.shape.price.optional(),
  negotiable: z.boolean().optional(),
}).strict().refine(input => input.price !== undefined || input.negotiable !== undefined,
  'Provide a price or negotiable setting');

export function updatePricing(ownerId: string, id: string, input: z.infer<typeof pricingSchema>, requestId?: string) {
  return editProperty(ownerId, id, input, requestId, true);
}

const auditMetadata = z.object({ changes: z.array(z.unknown()) });
const priceChange = z.object({ field: z.literal('price'), previous: z.number(), updated: z.number() });

export async function priceHistory(ownerId: string, id: string) {
  const entries = await propertyHistory(ownerId, id);
  return entries.flatMap(({ id, actorId, createdAt, metadata }) => {
    const parsed = auditMetadata.safeParse(metadata);
    if (!parsed.success) return [];
    return parsed.data.changes.flatMap(change => {
      const result = priceChange.safeParse(change);
      if (!result.success || result.data.previous === result.data.updated) return [];
      return [{ id, actorId, createdAt, oldPrice: result.data.previous, newPrice: result.data.updated }];
    });
  });
}
