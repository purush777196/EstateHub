import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type {
  AreaUnit,
  ListingIntent,
  MaintenanceStatus,
  OfferStatus,
  PaymentStatusType,
  PropertyListingStatus,
  RentalApplicationStatus,
  VisitStatus,
} from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number, intent?: ListingIntent): string {
  if (!Number.isFinite(amount)) return 'Rs. 0';
  if (intent === 'RENT') {
    return `Rs. ${amount.toLocaleString('en-IN')}/month`;
  }
  if (amount >= 10000000) {
    const cr = amount / 10000000;
    return `Rs. ${Number.isInteger(cr) ? cr : cr.toFixed(2)} Crore`;
  }
  if (amount >= 100000) {
    const lakh = amount / 100000;
    return `Rs. ${Number.isInteger(lakh) ? lakh : lakh.toFixed(1)} Lakh`;
  }
  return `Rs. ${amount.toLocaleString('en-IN')}`;
}

export function formatINRCompact(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatArea(area: number, unit: AreaUnit): string {
  const unitLabel: Record<AreaUnit, string> = {
    SQ_FT: 'sq.ft.',
    SQ_YARDS: 'sq.yds.',
    ACRES: 'acres',
  };
  return `${area.toLocaleString('en-IN')} ${unitLabel[unit]}`;
}

export function calculateEMI(principal: number, annualRatePercent: number, tenureYears: number) {
  if (principal <= 0 || tenureYears <= 0) {
    return { monthlyEmi: 0, totalPayment: 0, totalInterest: 0 };
  }
  const monthlyRate = annualRatePercent / 12 / 100;
  const months = tenureYears * 12;
  if (monthlyRate === 0) {
    const emi = Math.round(principal / months);
    return { monthlyEmi: emi, totalPayment: principal, totalInterest: 0 };
  }
  const factor = Math.pow(1 + monthlyRate, months);
  const monthlyEmi = Math.round((principal * monthlyRate * factor) / (factor - 1));
  const totalPayment = monthlyEmi * months;
  const totalInterest = totalPayment - principal;
  return { monthlyEmi, totalPayment, totalInterest };
}

export function calculateRentalYield(
  propertyPrice: number,
  monthlyRent: number,
  annualExpenses = 0,
) {
  if (propertyPrice <= 0) {
    return { grossYieldPercent: 0, netYieldPercent: 0, annualRent: 0, netAnnualIncome: 0 };
  }
  const annualRent = monthlyRent * 12;
  const netAnnualIncome = Math.max(0, annualRent - annualExpenses);
  const grossYieldPercent = Number(((annualRent / propertyPrice) * 100).toFixed(2));
  const netYieldPercent = Number(((netAnnualIncome / propertyPrice) * 100).toFixed(2));
  return { grossYieldPercent, netYieldPercent, annualRent, netAnnualIncome };
}

export function exportToCSV<T extends Record<string, unknown>>(filename: string, rows: T[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvContent = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((header) => {
          const raw = row[header] ?? '';
          const str = typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
          return `"${str.replace(/"/g, '""')}"`;
        })
        .join(','),
    ),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Strict workflow transition validators
const LISTING_TRANSITIONS: Record<PropertyListingStatus, PropertyListingStatus[]> = {
  DRAFT: ['PENDING_APPROVAL', 'ARCHIVED'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'ARCHIVED'],
  APPROVED: ['PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['ARCHIVED', 'SOLD', 'RENTED'],
  REJECTED: ['DRAFT', 'PENDING_APPROVAL', 'ARCHIVED'],
  ARCHIVED: ['DRAFT'],
  SOLD: ['ARCHIVED'],
  RENTED: ['ARCHIVED'],
};

const VISIT_TRANSITIONS: Record<VisitStatus, VisitStatus[]> = {
  REQUESTED: ['CONFIRMED', 'RESCHEDULED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'RESCHEDULED', 'CANCELLED'],
  RESCHEDULED: ['CONFIRMED', 'COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const RENTAL_APP_TRANSITIONS: Record<RentalApplicationStatus, RentalApplicationStatus[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'WITHDRAWN'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'WITHDRAWN'],
  APPROVED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

const MAINTENANCE_TRANSITIONS: Record<MaintenanceStatus, MaintenanceStatus[]> = {
  OPEN: ['ASSIGNED'],
  ASSIGNED: ['IN_PROGRESS'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: [],
};

const PAYMENT_TRANSITIONS: Record<PaymentStatusType, PaymentStatusType[]> = {
  PENDING: ['COMPLETED', 'FAILED'],
  COMPLETED: ['REFUNDED'],
  FAILED: ['PENDING'],
  REFUNDED: [],
};

const OFFER_TRANSITIONS: Record<OfferStatus, OfferStatus[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'COUNTERED', 'ACCEPTED', 'REJECTED'],
  UNDER_REVIEW: ['COUNTERED', 'ACCEPTED', 'REJECTED'],
  COUNTERED: ['ACCEPTED', 'REJECTED', 'UNDER_REVIEW'],
  ACCEPTED: [],
  REJECTED: [],
};

export function canTransitionListing(from: PropertyListingStatus, to: PropertyListingStatus) {
  return LISTING_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionVisit(from: VisitStatus, to: VisitStatus) {
  return VISIT_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionRentalApp(
  from: RentalApplicationStatus,
  to: RentalApplicationStatus,
) {
  return RENTAL_APP_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionMaintenance(from: MaintenanceStatus, to: MaintenanceStatus) {
  return MAINTENANCE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionPayment(from: PaymentStatusType, to: PaymentStatusType) {
  return PAYMENT_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionOffer(from: OfferStatus, to: OfferStatus) {
  return OFFER_TRANSITIONS[from]?.includes(to) ?? false;
}
