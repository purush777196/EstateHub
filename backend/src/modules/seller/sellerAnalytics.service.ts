import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { seller } from './sellerProperty.service.js';

export interface ReportRange { from?: string; to?: string }

function interval({ from, to }: ReportRange) {
  return {
    ...(from && { gte: new Date(from + 'T00:00:00.000Z') }),
    ...(to && { lt: new Date(Date.parse(to + 'T00:00:00.000Z') + 86400000) }),
  };
}

function completedSales(db: Prisma.TransactionClient, sellerId: string, range: ReportRange) {
  return db.propertyPurchase.findMany({
    where: {
      sellerId, seller: seller(sellerId), bookingStatus: 'CONFIRMED', purchaseStatus: 'COMPLETED',
      property: { listingType: 'SALE' }, purchasedAt: interval(range),
    },
    select: {
      id: true, propertyId: true, purchasedAt: true, buyerId: true, agreedAmount: true,
      property: { select: { title: true, location: { select: { city: true } } } },
      buyer: { select: { profile: { select: { fullName: true } } } },
    },
    orderBy: [{ purchasedAt: 'desc' }, { id: 'desc' }],
  });
}

type Sales = Awaited<ReturnType<typeof completedSales>>;

function totals(sales: Sales) {
  const months = new Map<string, { sales: number; revenue: Prisma.Decimal }>();
  let revenue = new Prisma.Decimal(0);
  for (const sale of sales) {
    const key = sale.purchasedAt.toISOString().slice(0, 7);
    const month = months.get(key) ?? { sales: 0, revenue: new Prisma.Decimal(0) };
    month.sales++;
    month.revenue = month.revenue.plus(sale.agreedAmount);
    months.set(key, month);
    revenue = revenue.plus(sale.agreedAmount);
  }
  return {
    totalRevenue: revenue.toNumber(),
    soldPropertyCount: new Set(sales.map(s => s.propertyId)).size,
    monthly: [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, data]) => ({
      month, sales: data.sales, revenue: data.revenue.toNumber(),
    })),
  };
}

export async function salesHistory(sellerId: string, range: ReportRange) {
  const sales = await completedSales(prisma, sellerId, range);
  return {
    ...totals(sales),
    items: sales.map(sale => ({
      id: sale.id, propertyTitle: sale.property.title, city: sale.property.location?.city ?? '',
      buyerName: sale.buyer.profile?.fullName || 'Buyer', purchasedAt: sale.purchasedAt,
      amount: Number(sale.agreedAmount),
    })),
  };
}

export function sellerAnalytics(sellerId: string, range: ReportRange) {
  return prisma.$transaction(async db => {
    const period = interval(range);
    const properties = await db.property.findMany({
      where: { ownerId: sellerId, owner: seller(sellerId) },
      select: {
        id: true, title: true, status: true, archivedAt: true, viewsCount: true,
        _count: { select: { viewHistory: { where: { viewedAt: period } } } },
        enquiries: { where: { createdAt: period }, select: { buyerId: true, createdAt: true } },
      },
    });
    const sales = await completedSales(db, sellerId, range);
    const stats = new Map<string, { propertyId: string; propertyTitle: string; views: number;
      enquiries: number; sales: number; revenue: number }>();
    const leads = new Map<string, number>();
    let activeListings = 0, pendingListings = 0, views = 0, enquiries = 0, converted = 0;

    for (const property of properties) {
      if (!property.archivedAt && property.status === 'PUBLISHED') activeListings++;
      if (!property.archivedAt && property.status === 'PENDING_APPROVAL') pendingListings++;
      const count = Math.max(property._count.viewHistory, range.from || range.to ? 0 : property.viewsCount);
      views += count;
      enquiries += property.enquiries.length;
      for (const lead of property.enquiries) {
        const key = property.id + ':' + lead.buyerId;
        leads.set(key, Math.min(leads.get(key) ?? Infinity, lead.createdAt.getTime()));
      }
      stats.set(property.id, {
        propertyId: property.id, propertyTitle: property.title, views: count,
        enquiries: property.enquiries.length, sales: 0, revenue: 0,
      });
    }

    for (const sale of sales) {
      // Historical sales remain the seller's even after a change of ownership.
      const row = stats.get(sale.propertyId) ?? {
        propertyId: sale.propertyId, propertyTitle: sale.property.title, views: 0, enquiries: 0, sales: 0, revenue: 0,
      };
      row.sales++;
      row.revenue = new Prisma.Decimal(row.revenue).plus(sale.agreedAmount).toNumber();
      stats.set(row.propertyId, row);
      const key = sale.propertyId + ':' + sale.buyerId;
      if ((leads.get(key) ?? Infinity) <= sale.purchasedAt.getTime()) {
        converted++;
        leads.delete(key);
      }
    }
    const performance = [...stats.values()].filter(row => row.views || row.enquiries || row.sales)
      .sort((a, b) => b.revenue - a.revenue || b.enquiries - a.enquiries || b.views - a.views ||
        a.propertyTitle.localeCompare(b.propertyTitle));
    return {
      ...totals(sales), activeListings, pendingListings, views, enquiries, converted,
      conversionRate: enquiries ? Number((100 * converted / enquiries).toFixed(2)) : 0,
      performance,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
