import React, { useMemo, useState } from 'react';
import { Calculator, IndianRupee, TrendingUp } from 'lucide-react';
import { Card, Input, StatusBadge } from '@/components/ui';
import { calculateEMI, calculateRentalYield, formatINR } from '@/utils';

export const EMICalculator: React.FC<{ defaultPrice?: number }> = ({ defaultPrice = 8500000 }) => {
  const [propertyPrice, setPropertyPrice] = useState(defaultPrice);
  const [downPaymentPercent, setDownPaymentPercent] = useState(20);
  const [interestRate, setInterestRate] = useState(8.5);
  const [tenureYears, setTenureYears] = useState(20);

  const loanAmount = Math.max(0, Math.round(propertyPrice * (1 - downPaymentPercent / 100)));
  const result = useMemo(
    () => calculateEMI(loanAmount, interestRate, tenureYears),
    [loanAmount, interestRate, tenureYears],
  );

  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-2">
        <Calculator className="h-5 w-5 text-[#059669]" />
        <h3 className="text-base font-bold text-slate-900 dark:text-white">Home Loan EMI Calculator</h3>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Property Price (INR)
          <Input
            type="number"
            min={500000}
            step={100000}
            value={propertyPrice}
            onChange={(e) => setPropertyPrice(Number(e.target.value) || 0)}
            className="mt-1"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Down Payment ({downPaymentPercent}%)
          <input
            type="range"
            min={10}
            max={60}
            value={downPaymentPercent}
            onChange={(e) => setDownPaymentPercent(Number(e.target.value))}
            className="mt-3 w-full accent-[#059669]"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Interest Rate (% p.a.)
          <Input
            type="number"
            min={5}
            max={18}
            step={0.1}
            value={interestRate}
            onChange={(e) => setInterestRate(Number(e.target.value) || 0)}
            className="mt-1"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Tenure (Years)
          <Input
            type="number"
            min={1}
            max={30}
            value={tenureYears}
            onChange={(e) => setTenureYears(Number(e.target.value) || 1)}
            className="mt-1"
          />
        </label>
      </div>
      <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
        <div>
          <p className="text-[11px] text-slate-500">Monthly EMI</p>
          <p className="text-base font-bold text-[#059669]">
            Rs. {result.monthlyEmi.toLocaleString('en-IN')}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Principal Loan</p>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{formatINR(loanAmount)}</p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Total Interest</p>
          <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">
            {formatINR(result.totalInterest)}
          </p>
        </div>
      </div>
    </Card>
  );
};

export const RentalYieldCalculator: React.FC<{ defaultPrice?: number; defaultRent?: number }> = ({
  defaultPrice = 9500000,
  defaultRent = 34000,
}) => {
  const [price, setPrice] = useState(defaultPrice);
  const [monthlyRent, setMonthlyRent] = useState(defaultRent);
  const [annualExpenses, setAnnualExpenses] = useState(45000);

  const metrics = useMemo(
    () => calculateRentalYield(price, monthlyRent, annualExpenses),
    [price, monthlyRent, annualExpenses],
  );

  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-2">
        <TrendingUp className="h-5 w-5 text-[#D4AF37]" />
        <h3 className="text-base font-bold text-slate-900 dark:text-white">Rental Yield & ROI Calculator</h3>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Asset Value (INR)
          <Input
            type="number"
            value={price}
            onChange={(e) => setPrice(Number(e.target.value) || 0)}
            className="mt-1"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Monthly Rent (INR)
          <Input
            type="number"
            value={monthlyRent}
            onChange={(e) => setMonthlyRent(Number(e.target.value) || 0)}
            className="mt-1"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Annual Costs (INR)
          <Input
            type="number"
            value={annualExpenses}
            onChange={(e) => setAnnualExpenses(Number(e.target.value) || 0)}
            className="mt-1"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-4 dark:bg-slate-800/60">
        <div>
          <p className="text-[11px] text-slate-500">Gross Yield</p>
          <p className="text-base font-bold text-[#059669]">{metrics.grossYieldPercent}%</p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Net Yield</p>
          <p className="text-base font-bold text-[#0F172A] dark:text-white">{metrics.netYieldPercent}%</p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Annual Rent</p>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {formatINR(metrics.annualRent)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Net Income</p>
          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            {formatINR(metrics.netAnnualIncome)}
          </p>
        </div>
      </div>
    </Card>
  );
};

export const InvoicePreviewCard: React.FC<{
  invoiceNumber: string;
  clientName: string;
  propertyTitle: string;
  amount: number;
  gstAmount: number;
  totalAmount: number;
  status: string;
  issuedDate: string;
}> = ({ invoiceNumber, clientName, propertyTitle, amount, gstAmount, totalAmount, status, issuedDate }) => (
  <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800/50">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs font-semibold tracking-wider text-[#059669] uppercase">
          EstateHub Simulated Tax Invoice
        </p>
        <h4 className="text-lg font-bold text-slate-900 dark:text-white">{invoiceNumber}</h4>
        <p className="text-xs text-slate-500">Issued: {issuedDate}</p>
      </div>
      <StatusBadge status={status} />
    </div>
    <div className="border-t border-slate-200 pt-3 text-sm dark:border-slate-700">
      <p className="text-slate-500">Billed To: <strong className="text-slate-900 dark:text-white">{clientName}</strong></p>
      <p className="text-slate-500">Asset: <strong className="text-slate-900 dark:text-white">{propertyTitle}</strong></p>
    </div>
    <div className="space-y-1.5 border-t border-slate-200 pt-3 text-sm dark:border-slate-700">
      <div className="flex justify-between">
        <span className="text-slate-500">Base Amount</span>
        <span>Rs. {amount.toLocaleString('en-IN')}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-slate-500">Simulated GST (18%)</span>
        <span>Rs. {gstAmount.toLocaleString('en-IN')}</span>
      </div>
      <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900 dark:border-slate-700 dark:text-white">
        <span className="inline-flex items-center gap-1"><IndianRupee className="h-4 w-4" /> Total</span>
        <span>Rs. {totalAmount.toLocaleString('en-IN')}</span>
      </div>
    </div>
  </div>
);
