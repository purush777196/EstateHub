import { CATEGORY_LABELS, SUPPORTED_CITIES } from '@/constants';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

export interface MarketAnalyticsFilters {
  category?: string;
  startDate?: string;
  endDate?: string;
}

export interface MarketOverviewMetrics {
  totalPublishedProperties: number;
  totalSaleProperties: number;
  totalRentalProperties: number;
  averageSellingPrice: number;
  averageMonthlyRentalPrice: number;
}

export interface CategoryDistributionItem {
  category: string;
  label: string;
  totalCount: number;
  saleCount: number;
  rentCount: number;
  averageSalePrice: number;
  averageMonthlyRentalPrice: number;
}

export interface LocationStatItem {
  city: string;
  state: string;
  totalCount: number;
  saleCount: number;
  rentCount: number;
  averageSalePrice: number;
  averageMonthlyRentalPrice: number;
}

export interface MonthlyMarketTrendItem {
  period: string;
  totalAdded: number;
  saleAdded: number;
  rentAdded: number;
  cumulativeListings: number;
}

export interface MarketOverviewPayload {
  overview: MarketOverviewMetrics;
  topLocations: LocationStatItem[];
  filters: {
    category: string | null;
    startDate: string | null;
    endDate: string | null;
  };
}

export interface PropertyDistributionPayload {
  totalPublishedProperties: number;
  byCategory: CategoryDistributionItem[];
  byLocation: LocationStatItem[];
  filters: {
    category: string | null;
    startDate: string | null;
    endDate: string | null;
  };
}

export interface MarketTrendsPayload {
  totalPublishedProperties: number;
  items: MonthlyMarketTrendItem[];
  filters: {
    category: string | null;
    startDate: string | null;
    endDate: string | null;
  };
}

export function safeAverage(sum: number, count: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Math.round(sum / count);
}

function buildFilterQuery(filters: MarketAnalyticsFilters): string {
  const qs = new URLSearchParams();
  if (filters.category && filters.category !== 'ALL') {
    qs.set('category', filters.category);
  }
  if (filters.startDate) qs.set('startDate', filters.startDate);
  if (filters.endDate) qs.set('endDate', filters.endDate);
  return qs.toString() ? `?${qs.toString()}` : '';
}

function filterPublishedProperties(
  allProperties: Property[],
  filters: MarketAnalyticsFilters,
): Property[] {
  const startDate = filters.startDate?.trim() || undefined;
  const endDate = filters.endDate?.trim() || undefined;
  const category =
    filters.category && filters.category !== 'ALL' ? filters.category : undefined;

  return allProperties.filter((prop) => {
    if (prop.listingStatus !== 'PUBLISHED') return false;
    if (category && prop.category !== category) return false;
    const created = prop.createdAt.slice(0, 10);
    if (startDate && created < startDate) return false;
    if (endDate && created > endDate) return false;
    return true;
  });
}

function computeTopLocations(properties: Property[]): LocationStatItem[] {
  const stateLookup = new Map(
    SUPPORTED_CITIES.map((c) => [c.city.toLowerCase(), c.state]),
  );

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
    const city = prop.city.trim() || 'Unknown';
    const state = stateLookup.get(city.toLowerCase()) ?? 'India';
    const existing = byCity.get(city) ?? {
      city,
      state,
      totalCount: 0,
      saleCount: 0,
      rentCount: 0,
      saleSum: 0,
      rentSum: 0,
    };

    existing.totalCount += 1;
    if (prop.intent === 'RENT') {
      existing.rentCount += 1;
      existing.rentSum += prop.price;
    } else {
      existing.saleCount += 1;
      existing.saleSum += prop.price;
    }
    byCity.set(city, existing);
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
  async getMarketOverview(
    filters: MarketAnalyticsFilters = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketOverviewPayload>> {
    if (filters.startDate && filters.endDate && filters.endDate < filters.startDate) {
      return {
        success: false,
        statusCode: 400,
        error: 'End date must be on or after start date',
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.get<MarketOverviewPayload>(
        `/analytics/market-overview${buildFilterQuery(filters)}`,
        { bypassMockGuard: true },
      );
    }

    const published = filterPublishedProperties(
      usePropertyStore.getState().properties,
      filters,
    );

    const saleProps = published.filter((p) => p.intent !== 'RENT');
    const rentProps = published.filter((p) => p.intent === 'RENT');

    const totalSaleSum = saleProps.reduce((sum, p) => sum + p.price, 0);
    const totalRentSum = rentProps.reduce((sum, p) => sum + p.price, 0);

    return {
      success: true,
      message: 'Property market overview fetched',
      data: {
        overview: {
          totalPublishedProperties: published.length,
          totalSaleProperties: saleProps.length,
          totalRentalProperties: rentProps.length,
          averageSellingPrice: safeAverage(totalSaleSum, saleProps.length),
          averageMonthlyRentalPrice: safeAverage(totalRentSum, rentProps.length),
        },
        topLocations: computeTopLocations(published),
        filters: {
          category:
            filters.category && filters.category !== 'ALL' ? filters.category : null,
          startDate: filters.startDate || null,
          endDate: filters.endDate || null,
        },
      },
      source: 'MOCK',
    };
  },

  async getPropertyDistribution(
    filters: MarketAnalyticsFilters = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<PropertyDistributionPayload>> {
    if (filters.startDate && filters.endDate && filters.endDate < filters.startDate) {
      return {
        success: false,
        statusCode: 400,
        error: 'End date must be on or after start date',
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.get<PropertyDistributionPayload>(
        `/analytics/property-distribution${buildFilterQuery(filters)}`,
        { bypassMockGuard: true },
      );
    }

    const published = filterPublishedProperties(
      usePropertyStore.getState().properties,
      filters,
    );

    const byCat = new Map<
      string,
      {
        totalCount: number;
        saleCount: number;
        rentCount: number;
        saleSum: number;
        rentSum: number;
      }
    >();

    for (const prop of published) {
      const stats = byCat.get(prop.category) ?? {
        totalCount: 0,
        saleCount: 0,
        rentCount: 0,
        saleSum: 0,
        rentSum: 0,
      };
      stats.totalCount += 1;
      if (prop.intent === 'RENT') {
        stats.rentCount += 1;
        stats.rentSum += prop.price;
      } else {
        stats.saleCount += 1;
        stats.saleSum += prop.price;
      }
      byCat.set(prop.category, stats);
    }

    const labels = CATEGORY_LABELS as Record<string, string>;
    const byCategory: CategoryDistributionItem[] = [...byCat.entries()]
      .sort((a, b) => b[1].totalCount - a[1].totalCount)
      .map(([category, stats]) => ({
        category,
        label: labels[category] ?? category,
        totalCount: stats.totalCount,
        saleCount: stats.saleCount,
        rentCount: stats.rentCount,
        averageSalePrice: safeAverage(stats.saleSum, stats.saleCount),
        averageMonthlyRentalPrice: safeAverage(stats.rentSum, stats.rentCount),
      }));

    return {
      success: true,
      message: 'Property distribution fetched',
      data: {
        totalPublishedProperties: published.length,
        byCategory,
        byLocation: computeTopLocations(published),
        filters: {
          category:
            filters.category && filters.category !== 'ALL' ? filters.category : null,
          startDate: filters.startDate || null,
          endDate: filters.endDate || null,
        },
      },
      source: 'MOCK',
    };
  },

  async getMarketTrends(
    filters: MarketAnalyticsFilters = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketTrendsPayload>> {
    if (filters.startDate && filters.endDate && filters.endDate < filters.startDate) {
      return {
        success: false,
        statusCode: 400,
        error: 'End date must be on or after start date',
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.get<MarketTrendsPayload>(
        `/analytics/market-trends${buildFilterQuery(filters)}`,
        { bypassMockGuard: true },
      );
    }

    const published = filterPublishedProperties(
      usePropertyStore.getState().properties,
      filters,
    );

    const monthMap = new Map<
      string,
      { totalAdded: number; saleAdded: number; rentAdded: number }
    >();

    for (const prop of published) {
      const period = prop.createdAt.slice(0, 7);
      const bucket = monthMap.get(period) ?? {
        totalAdded: 0,
        saleAdded: 0,
        rentAdded: 0,
      };
      bucket.totalAdded += 1;
      if (prop.intent === 'RENT') {
        bucket.rentAdded += 1;
      } else {
        bucket.saleAdded += 1;
      }
      monthMap.set(period, bucket);
    }

    let runningTotal = 0;
    const items: MonthlyMarketTrendItem[] = [...monthMap.entries()]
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
      success: true,
      message: 'Property market trends fetched',
      data: {
        totalPublishedProperties: published.length,
        items,
        filters: {
          category:
            filters.category && filters.category !== 'ALL' ? filters.category : null,
          startDate: filters.startDate || null,
          endDate: filters.endDate || null,
        },
      },
      source: 'MOCK',
    };
  },
};
