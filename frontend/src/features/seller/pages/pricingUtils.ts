import type { Property } from '@/types';

export interface PriceEntry {
  id: string;
  createdAt: string;
  actorId?: string;
  oldPrice: number;
  newPrice: number;
}

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export function formatPrice(value: number, rental: boolean) {
  return currency.format(value) + (rental ? ' / month' : '');
}

export function priceDifference(previous: number, current: number) {
  if (previous <= 0 || previous === current) return '';
  const percent = Math.abs((current - previous) / previous * 100);
  return (percent < 0.01 ? '<0.01' : percent.toFixed(2)) + '% ' + (current > previous ? 'increase' : 'decrease');
}

export function demoPrices(history: Property['priceHistory']): PriceEntry[] {
  return history.slice(1).flatMap(({ price, date, actorId }, index) => {
    const oldPrice = history[index].price;
    return oldPrice === price ? [] : [{ id: String(index), createdAt: date, oldPrice, newPrice: price, actorId }];
  }).reverse();
}
