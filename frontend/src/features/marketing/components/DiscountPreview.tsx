import React from 'react';
import { AlertTriangle, BadgePercent, IndianRupee } from 'lucide-react';
import {
  calculateDiscountPreview,
  type DiscountType,
} from '@/features/marketing/services/promotion.service';
import { formatINR } from '@/utils';

export interface DiscountPreviewProps {
  baseAmount: number;
  discountType: DiscountType;
  discountValue: number;
  label?: string;
  compact?: boolean;
}

export const DiscountPreview: React.FC<DiscountPreviewProps> = ({
  baseAmount,
  discountType,
  discountValue,
  label = 'Eligible Property Price Preview',
  compact = false,
}) => {
  const preview = calculateDiscountPreview(baseAmount, discountType, discountValue);

  if (compact) {
    return (
      <div className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
        <span className="inline-flex items-center gap-1 font-semibold">
          {discountType === 'PERCENTAGE' ? (
            <>
              <BadgePercent className="h-3.5 w-3.5" />
              {discountValue}% off
            </>
          ) : (
            <>
              <IndianRupee className="h-3.5 w-3.5" />
              {formatINR(discountValue)} off
            </>
          )}
        </span>
        <span className="text-slate-500 dark:text-slate-400">•</span>
        <span>
          Sample ({formatINR(preview.baseAmount)} →{' '}
          <strong className="text-emerald-900 dark:text-emerald-200">
            {formatINR(preview.finalAmount)}
          </strong>
          , saves {formatINR(preview.discountAmount)})
        </span>
      </div>
    );
  }

  return (
    <div
      className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30"
      data-testid="discount-preview-card"
    >
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-emerald-900 dark:text-emerald-200">
          {label}
        </span>
        <span className="font-medium text-emerald-700 dark:text-emerald-300">
          {preview.savingsPercent}% effective savings
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <p className="text-slate-500 dark:text-slate-400">Eligible Base</p>
          <p className="font-semibold text-slate-900 dark:text-white">
            {formatINR(preview.baseAmount)}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">Discount</p>
          <p className="font-semibold text-emerald-700 dark:text-emerald-300">
            -{formatINR(preview.discountAmount)}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">Net Price</p>
          <p className="font-bold text-slate-900 dark:text-white">
            {formatINR(preview.finalAmount)}
          </p>
        </div>
      </div>

      {preview.exceedsBaseAmount && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Discount exceeds the eligible base amount and must be reduced.
        </p>
      )}
    </div>
  );
};
