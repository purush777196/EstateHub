import React, { useMemo, useState } from 'react';
import { Wallet } from 'lucide-react';
import { Badge, Card, Input } from '@/components/ui';
import {
  calculateHomeLoanAffordability,
  validateAffordabilityInputs,
} from '@/features/buyer/utils/financialUtils';
import { formatINR } from '@/utils';

export const AffordabilityCalculator: React.FC = () => {
  const [income, setIncome] = useState('180000');
  const [obligations, setObligations] = useState('25000');
  const [downPayment, setDownPayment] = useState('2000000');
  const [interestRate, setInterestRate] = useState('8.5');
  const [tenureYears, setTenureYears] = useState('20');

  const parsedInput = useMemo(
    () => ({
      monthlyNetIncome: income.trim() === '' ? Number.NaN : Number(income),
      existingMonthlyEmis: obligations.trim() === '' ? Number.NaN : Number(obligations),
      availableDownPayment: downPayment.trim() === '' ? Number.NaN : Number(downPayment),
      annualInterestRate: interestRate.trim() === '' ? Number.NaN : Number(interestRate),
      tenureYears: tenureYears.trim() === '' ? Number.NaN : Number(tenureYears),
      maxDtiPercent: 45,
    }),
    [income, obligations, downPayment, interestRate, tenureYears],
  );

  const validationError = useMemo(
    () => validateAffordabilityInputs(parsedInput),
    [parsedInput],
  );

  const result = useMemo(
    () => (validationError ? null : calculateHomeLoanAffordability(parsedInput)),
    [parsedInput, validationError],
  );

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-[#D4AF37]" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Home Loan Affordability Calculator
          </h3>
        </div>
        <Badge variant="info">Financial Estimate</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Monthly Net Income (INR)
          <Input
            type="number"
            min={1}
            aria-label="Monthly Net Income (INR)"
            value={income}
            onChange={(e) => setIncome(e.target.value)}
            className="mt-1"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Existing Monthly EMIs (INR)
          <Input
            type="number"
            min={0}
            aria-label="Existing Monthly EMIs (INR)"
            value={obligations}
            onChange={(e) => setObligations(e.target.value)}
            className="mt-1"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Available Down Payment (INR)
          <Input
            type="number"
            min={0}
            aria-label="Available Down Payment (INR)"
            value={downPayment}
            onChange={(e) => setDownPayment(e.target.value)}
            className="mt-1"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Interest Rate (% p.a.)
            <Input
              type="number"
              min={0}
              max={30}
              step={0.1}
              aria-label="Affordability Interest Rate (%)"
              value={interestRate}
              onChange={(e) => setInterestRate(e.target.value)}
              className="mt-1"
            />
          </label>
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Tenure (Years)
            <Input
              type="number"
              min={1}
              max={40}
              aria-label="Affordability Tenure (Years)"
              value={tenureYears}
              onChange={(e) => setTenureYears(e.target.value)}
              className="mt-1"
            />
          </label>
        </div>
      </div>

      {validationError ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {validationError}
        </p>
      ) : (
        result && (
          <div className="space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            {result.exceedsDtiLimit && (
              <p className="rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                Existing EMIs exceed the recommended {result.dtiPercentUsed}% debt-to-income limit.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-slate-500">
                  Max EMI Capacity ({result.dtiPercentUsed}% DTI)
                </p>
                <p className="text-base font-bold text-[#059669]" data-testid="affordability-emi">
                  Rs. {result.maxMonthlyEmiCapacity.toLocaleString('en-IN')}/mo
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Estimated Loan Eligibility</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white" data-testid="affordability-loan">
                  {formatINR(result.eligibleLoanAmount)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Max Property Budget</p>
                <p className="text-sm font-bold text-[#059669]" data-testid="affordability-budget">
                  {formatINR(result.maxAffordablePropertyBudget)}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Indicative financial estimate based on {result.dtiPercentUsed}% debt-to-income ratio. Not a formal loan sanction.
            </p>
          </div>
        )
      )}
    </Card>
  );
};
