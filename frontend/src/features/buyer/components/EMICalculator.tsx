import React, { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import { Badge, Card, Input } from '@/components/ui';
import {
  calculateBuyerEmiSummary,
  validateEmiInputs,
} from '@/features/buyer/utils/financialUtils';
import { formatINR } from '@/utils';

export const EMICalculator: React.FC<{ defaultPrice?: number }> = ({
  defaultPrice = 8500000,
}) => {
  const [propertyPrice, setPropertyPrice] = useState(String(defaultPrice));
  const [downPaymentPercent, setDownPaymentPercent] = useState('20');
  const [interestRate, setInterestRate] = useState('8.5');
  const [tenureYears, setTenureYears] = useState('20');

  const parsedInput = useMemo(
    () => ({
      propertyPrice: propertyPrice.trim() === '' ? Number.NaN : Number(propertyPrice),
      downPaymentPercent:
        downPaymentPercent.trim() === '' ? Number.NaN : Number(downPaymentPercent),
      annualInterestRate: interestRate.trim() === '' ? Number.NaN : Number(interestRate),
      tenureYears: tenureYears.trim() === '' ? Number.NaN : Number(tenureYears),
    }),
    [propertyPrice, downPaymentPercent, interestRate, tenureYears],
  );

  const validationError = useMemo(
    () => validateEmiInputs(parsedInput),
    [parsedInput],
  );

  const summary = useMemo(
    () =>
      validationError
        ? null
        : calculateBuyerEmiSummary(parsedInput),
    [parsedInput, validationError],
  );

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-[#059669]" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            EMI &amp; Down Payment Calculator
          </h3>
        </div>
        <Badge variant="info">Financial Estimate</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Property Price (INR)
          <Input
            type="number"
            min={1}
            aria-label="Property Price (INR)"
            value={propertyPrice}
            onChange={(e) => setPropertyPrice(e.target.value)}
            className="mt-1"
          />
        </label>

        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Down Payment (%)
          <Input
            type="number"
            min={0}
            max={90}
            step={1}
            aria-label="Down Payment (%)"
            value={downPaymentPercent}
            onChange={(e) => setDownPaymentPercent(e.target.value)}
            className="mt-1"
          />
        </label>

        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Interest Rate (% p.a.)
          <Input
            type="number"
            min={0}
            max={30}
            step={0.1}
            aria-label="Interest Rate (% p.a.)"
            value={interestRate}
            onChange={(e) => setInterestRate(e.target.value)}
            className="mt-1"
          />
        </label>

        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Loan Tenure (Years)
          <Input
            type="number"
            min={1}
            max={40}
            aria-label="Loan Tenure (Years)"
            value={tenureYears}
            onChange={(e) => setTenureYears(e.target.value)}
            className="mt-1"
          />
        </label>
      </div>

      {validationError ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {validationError}
        </p>
      ) : (
        summary && (
          <div className="space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-slate-500">Estimated Monthly EMI</p>
                <p className="text-base font-bold text-[#059669]" data-testid="emi-monthly">
                  Rs. {summary.monthlyEmi.toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">
                  Down Payment ({summary.downPaymentPercent}%)
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white" data-testid="emi-down-payment">
                  {formatINR(summary.downPaymentAmount)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Principal Loan Amount</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {formatINR(summary.principalLoanAmount)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Total Interest Payable</p>
                <p className="text-sm font-semibold text-amber-600 dark:text-amber-400" data-testid="emi-total-interest">
                  {formatINR(summary.totalInterest)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Total Repayment</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white" data-testid="emi-total-repayment">
                  {formatINR(summary.totalRepayment)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Est. Stamp Duty &amp; Reg (7%)</p>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {formatINR(summary.estimatedStampDutyAndReg)}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Indicative financial estimate only. Actual EMI, stamp duty, and loan sanction terms depend on lender underwriting.
            </p>
          </div>
        )
      )}
    </Card>
  );
};
