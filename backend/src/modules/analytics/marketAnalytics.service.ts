import {
  PropertyCategory,
  PropertyListingType,
  PropertyStatus,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export interface MarketAnalyticsFilter {
  category?: PropertyCategory;
  startDate?: string;
  endDate?: string;
}

interface PublishedPropertyRow {
  id: string;
  category: PropertyCategory;
  listingType: PropertyListingType;
  price: unknown;
  createdAt: Date;
  location: {
    city: string;
    state: string;
  };
}

const CATEGORY_LABELS: Record<PropertyCategory, string> = {
  APARTMENT: 'Apartment',
  VILLA: 'Villa',
  INDEPENDENT_HOUSE: 'Independent House',
  RESIDENTIAL_PLOT: 'Residential Plot',
  AGRICULTURAL_LAND: 'Agricultural Land',
  COMMERCIAL: 'Commercial',
  OFFICE: 'Office Space',
  WAREHOUSE: 'Warehouse',
};

function parseDateStrict(dateStr: string, label: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw ApiError.badRequest(`${label} must be in YYYY-MM-DD format`);
  }
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== dateStr
  ) {
    throw ApiError.badRequest(`${label} is not a valid calendar date`);
  }
  return dateStr;
}

function safeAverage(sum: number, count: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Math.round(sum / count);
}

async function fetchPublishedProperties(
  filter: MarketAnalyticsFilter = {},
): Promise<{
  properties: PublishedPropertyRow[];
  appliedFilters: {
    category: PropertyCategory | null;
    startDate: string | null;
    endDate: string | null;
  };
}> {
  const startDate = filter.startDate
    ? parseDateStrict(filter.startDate, 'Start date')
    : undefined;
  const endDate = filter.endDate
    ? parseDateStrict(filter.endDate, 'End date')
    : undefined;

  if (startDate && endDate && endDate < startDate) {
    throw ApiError.badRequest('End date must be on or after start date');
  }

  const createdAtFilter: { gte?: Date; lte?: Date } = {};
  if (startDate) {
    createdAtFilter.gte = new Date(`${startDate}T00:00:00.000Z`);
  }
  if (endDate) {
    createdAtFilter.lte = new Date(`${endDate}T23:59:59.999Z`);
  }

  const rows = await prisma.property.findMany({
    where: {
      status: PropertyStatus.PUBLISHED,
      archivedAt: null,
      ...(filter.category ? { category: filter.category } : {}),
      ...(startDate || endDate ? { createdAt: createdAtFilter } : {}),
    },
    select: {
      id: true,
      category: true,
      listingType: true,
      price: true,
      createdAt: true,
      location: {
        select: {
          city: true,
          state: true,
        },
      },
    },
    orderBy: [{ createdAt: 'asc' }],
  });

  // Defensive filter ensuring no archived or non-published rows leak if mocked
  const publishedOnly = (rows as unknown as Array<
    PublishedPropertyRow & { status?: PropertyStatus; archivedAt?: Date | null }
  >).filter(
    (row) =>
      (row.status === undefined || row.status === PropertyStatus.PUBLISHED) &&
      (row.archivedAt === undefined || row.archivedAt === null),
  );

  return {
    properties: publishedOnly,
    appliedFilters: {
      category: filter.category ?? null,
      startDate: startDate ?? null,
      endDate: endDate ?? null,
    },
  };
}

function buildLocationStats(properties: PublishedPropertyRow[]) {
  const byCity = new Map<
    string,
    {
      city: string;
      state: string;
      totalCount: number;
      saleCount: number;
      rentCount: number;
      saleSum: number;
      rentSum: number;
    }
  >();

  for (const prop of properties) {
    const city = prop.location?.city?.trim() || 'Unknown';
    const state = prop.location?.state?.trim() || 'India';
    const price = Number(prop.price) || 0;
    const entry = byCity.get(city) ?? {
      city,
      state,
      totalCount: 0,
      saleCount: 0,
      rentCount: 0,
      saleSum: 0,
      rentSum: 0,
    };

    entry.totalCount += 1;
    if (prop.listingType === PropertyListingType.RENT) {
      entry.rentCount += 1;
      entry.rentSum += price;
    } else {
      entry.saleCount += 1;
      entry.saleSum += price;
    }
    byCity.set(city, entry);
  }

  return [...byCity.values()]
    .sort((a, b) => b.totalCount - a.totalCount || a.city.localeCompare(b.city))
    .slice(0, 10)
    .map((loc) => ({
      city: loc.city,
      state: loc.state,
      totalCount: loc.totalCount,
      saleCount: loc.saleCount,
      rentCount: loc.rentCount,
      averageSalePrice: safeAverage(loc.saleSum, loc.saleCount),
      averageMonthlyRentalPrice: safeAverage(loc.rentSum, loc.rentCount),
    }));
}

export const marketAnalyticsService = {
  async getMarketOverview(filter: MarketAnalyticsFilter = {}) {
    const { properties, appliedFilters } = await fetchPublishedProperties(filter);

    const saleProps = properties.filter(
      (p) => p.listingType === PropertyListingType.SALE,
    );
    const rentProps = properties.filter(
      (p) => p.listingType === PropertyListingType.RENT,
    );

    const totalSalePrice = saleProps.reduce(
      (sum, p) => sum + (Number(p.price) || 0),
      0,
    );
    const totalRentPrice = rentProps.reduce(
      (sum, p) => sum + (Number(p.price) || 0),
      0,
    );

    return {
      overview: {
        totalPublishedProperties: properties.length,
        totalSaleProperties: saleProps.length,
        totalRentalProperties: rentProps.length,
        averageSellingPrice: safeAverage(totalSalePrice, saleProps.length),
        averageMonthlyRentalPrice: safeAverage(totalRentPrice, rentProps.length),
      },
      topLocations: buildLocationStats(properties),
      filters: appliedFilters,
    };
  },

  async getPropertyDistribution(filter: MarketAnalyticsFilter = {}) {
    const { properties, appliedFilters } = await fetchPublishedProperties(filter);

    const byCat = new Map<
      PropertyCategory,
      {
        totalCount: number;
        saleCount: number;
        rentCount: number;
        saleSum: number;
        rentSum: number;
      }
    >();

    for (const prop of properties) {
      const price = Number(prop.price) || 0;
      const entry = byCat.get(prop.category) ?? {
        totalCount: 0,
        saleCount: 0,
        rentCount: 0,
        saleSum: 0,
        rentSum: 0,
      };
      entry.totalCount += 1;
      if (prop.listingType === PropertyListingType.RENT) {
        entry.rentCount += 1;
        entry.rentSum += price;
      } else {
        entry.saleCount += 1;
        entry.saleSum += price;
      }
      byCat.set(prop.category, entry);
    }

    const byCategory = [...byCat.entries()]
      .sort((a, b) => b[1].totalCount - a[1].totalCount)
      .map(([category, stats]) => ({
        category,
        label: CATEGORY_LABELS[category] ?? category,
        totalCount: stats.totalCount,
        saleCount: stats.saleCount,
        rentCount: stats.rentCount,
        averageSalePrice: safeAverage(stats.saleSum, stats.saleCount),
        averageMonthlyRentalPrice: safeAverage(stats.rentSum, stats.rentCount),
      }));

    return {
      totalPublishedProperties: properties.length,
      byCategory,
      byLocation: buildLocationStats(properties),
      filters: appliedFilters,
    };
  },

  async getMarketTrends(filter: MarketAnalyticsFilter = {}) {
    const { properties, appliedFilters } = await fetchPublishedProperties(filter);

    const monthMap = new Map<
      string,
      { totalAdded: number; saleAdded: number; rentAdded: number }
    >();

    for (const prop of properties) {
      const period = prop.createdAt.toISOString().slice(0, 7);
      const bucket = monthMap.get(period) ?? {
        totalAdded: 0,
        saleAdded: 0,
        rentAdded: 0,
      };
      bucket.totalAdded += 1;
      if (prop.listingType === PropertyListingType.RENT) {
        bucket.rentAdded += 1;
      } else {
        bucket.saleAdded += 1;
      }
      monthMap.set(period, bucket);
    }

    let runningTotal = 0;
    const items = [...monthMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, stats]) => {
        runningTotal += stats.totalAdded;
        return {
          period,
          totalAdded: stats.totalAdded,
          saleAdded: stats.saleAdded,
          rentAdded: stats.rentAdded,
          cumulativeListings: runningTotal,
        };
      });

    return {
      totalPublishedProperties: properties.length,
      items,
      filters: appliedFilters,
    };
  },
};
