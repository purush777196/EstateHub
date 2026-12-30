import type { AreaUnit, ListingIntent, Property } from '@/types';
import { formatArea, formatINR } from '@/utils';

export const MAX_COMPARE_PROPERTIES = 4;

const AREA_TO_SQFT_FACTOR: Record<AreaUnit, number> = {
  SQ_FT: 1,
  SQ_YARDS: 9,
  ACRES: 43560,
};

export function normalizeAreaToSqFt(
  area: number | string,
  unit: AreaUnit = 'SQ_FT',
): number {
  const numericArea = Number(area);
  if (!Number.isFinite(numericArea) || numericArea < 0) return 0;
  const factor = AREA_TO_SQFT_FACTOR[unit] ?? 1;
  return Number((numericArea * factor).toFixed(2));
}

export function normalizePriceInr(
  price: number | string,
  intent: ListingIntent = 'BUY',
  annualizeRent = true,
): number {
  const numericPrice = Number(price);
  if (!Number.isFinite(numericPrice) || numericPrice < 0) return 0;
  if (intent === 'RENT' && annualizeRent) {
    return Math.round(numericPrice * 12);
  }
  return Math.round(numericPrice);
}

export function formatFurnishingLabel(furnishing: Property['furnishing']): string {
  return furnishing
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export interface ComparisonCell {
  propertyId: string;
  display: string;
  secondary?: string;
  amenities?: string[];
  normalizedValue: string | number;
}

export type ComparisonRowKey =
  | 'price'
  | 'location'
  | 'area'
  | 'bedrooms'
  | 'bathrooms'
  | 'furnishing'
  | 'amenities';

export interface ComparisonRow {
  key: ComparisonRowKey;
  label: string;
  isDifferent: boolean;
  values: ComparisonCell[];
}

export function addUniqueCompareId(
  currentIds: string[],
  propertyId: string,
  maxCount = MAX_COMPARE_PROPERTIES,
): { nextIds: string[]; added: boolean; duplicate: boolean; limitReached: boolean } {
  const deduplicated = Array.from(new Set(currentIds));
  if (deduplicated.includes(propertyId)) {
    return {
      nextIds: deduplicated,
      added: false,
      duplicate: true,
      limitReached: false,
    };
  }
  if (deduplicated.length >= maxCount) {
    return {
      nextIds: deduplicated,
      added: false,
      duplicate: false,
      limitReached: true,
    };
  }
  return {
    nextIds: [...deduplicated, propertyId],
    added: true,
    duplicate: false,
    limitReached: false,
  };
}

function hasDifference(values: ComparisonCell[]): boolean {
  if (values.length <= 1) return false;
  const first = values[0]?.normalizedValue;
  return values.some((cell) => cell.normalizedValue !== first);
}

export function buildComparisonRows(properties: Property[]): ComparisonRow[] {
  if (properties.length === 0) return [];

  const uniqueIntents = new Set(properties.map((p) => p.intent));
  const hasMixedIntents = uniqueIntents.size > 1 && uniqueIntents.has('RENT');

  const priceCells: ComparisonCell[] = properties.map((p) => {
    const rawPrice = Number(p.price) || 0;
    const comparablePrice = normalizePriceInr(rawPrice, p.intent, hasMixedIntents);
    const areaSqFt = normalizeAreaToSqFt(p.builtUpArea, p.areaUnit);
    const unitPrice = areaSqFt > 0 ? Math.round(rawPrice / areaSqFt) : 0;

    let secondary: string | undefined;
    if (hasMixedIntents && p.intent === 'RENT') {
      secondary = `Normalized: ${formatINR(comparablePrice)}/yr`;
    } else if (unitPrice > 0) {
      secondary = `Rs. ${unitPrice.toLocaleString('en-IN')}/sq.ft.${p.intent === 'RENT' ? '/mo' : ''}`;
    }

    return {
      propertyId: p.id,
      display: formatINR(rawPrice, p.intent),
      secondary,
      normalizedValue: comparablePrice,
    };
  });

  const locationCells: ComparisonCell[] = properties.map((p) => {
    const display = [p.locality, p.city].filter(Boolean).join(', ') || 'Not specified';
    return {
      propertyId: p.id,
      display,
      normalizedValue: display.trim().toLowerCase(),
    };
  });

  const areaCells: ComparisonCell[] = properties.map((p) => {
    const normalizedSqFt = normalizeAreaToSqFt(p.builtUpArea, p.areaUnit);
    return {
      propertyId: p.id,
      display: formatArea(p.builtUpArea, p.areaUnit),
      secondary:
        p.areaUnit !== 'SQ_FT'
          ? `Normalized: ${normalizedSqFt.toLocaleString('en-IN')} sq.ft.`
          : undefined,
      normalizedValue: normalizedSqFt,
    };
  });

  const bedroomCells: ComparisonCell[] = properties.map((p) => ({
    propertyId: p.id,
    display: `${p.bedrooms} ${p.bedrooms === 1 ? 'Bed' : 'Beds'}`,
    normalizedValue: p.bedrooms,
  }));

  const bathroomCells: ComparisonCell[] = properties.map((p) => ({
    propertyId: p.id,
    display: `${p.bathrooms} ${p.bathrooms === 1 ? 'Bath' : 'Baths'}`,
    normalizedValue: p.bathrooms,
  }));

  const furnishingCells: ComparisonCell[] = properties.map((p) => {
    const formatted = formatFurnishingLabel(p.furnishing);
    return {
      propertyId: p.id,
      display: formatted,
      normalizedValue: p.furnishing,
    };
  });

  const amenitiesCells: ComparisonCell[] = properties.map((p) => {
    const sorted = Array.from(new Set(p.amenities.map((a) => a.trim()).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b),
    );
    return {
      propertyId: p.id,
      display: sorted.length > 0 ? sorted.join(', ') : 'None listed',
      amenities: sorted,
      normalizedValue: sorted.map((a) => a.toLowerCase()).join('|'),
    };
  });

  const rows: Omit<ComparisonRow, 'isDifferent'>[] = [
    { key: 'price', label: 'Price', values: priceCells },
    { key: 'location', label: 'Location', values: locationCells },
    { key: 'area', label: 'Area (Built-Up)', values: areaCells },
    { key: 'bedrooms', label: 'Bedrooms', values: bedroomCells },
    { key: 'bathrooms', label: 'Bathrooms', values: bathroomCells },
    { key: 'furnishing', label: 'Furnishing', values: furnishingCells },
    { key: 'amenities', label: 'Amenities', values: amenitiesCells },
  ];

  return rows.map((row) => ({
    ...row,
    isDifferent: hasDifference(row.values),
  }));
}
