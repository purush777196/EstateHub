import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AffordabilityCalculator } from '@/features/buyer/components/AffordabilityCalculator';
import { EMICalculator } from '@/features/buyer/components/EMICalculator';
import { PurchaseHistory } from '@/features/buyer/components/PurchaseHistory';
import { PurchaseTracker } from '@/features/buyer/components/PurchaseTracker';
import { purchasesService } from '@/features/buyer/services/purchases.service';
import {
  calculateBuyerEmiSummary,
  calculateHomeLoanAffordability,
  validateAffordabilityInputs,
  validateEmiInputs,
} from '@/features/buyer/utils/financialUtils';
import { usePropertyStore } from '@/store/propertyStore';

describe('PR 010 – Purchase Tracking and Financial Calculators', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates calculator inputs and handles zero interest rates accurately', () => {
    expect(
      validateEmiInputs({
        propertyPrice: 0,
        downPaymentPercent: 20,
        annualInterestRate: 8.5,
        tenureYears: 20,
      }),
    ).toMatch(/Property price/i);

    expect(
      validateEmiInputs({
        propertyPrice: 10000000,
        downPaymentPercent: 20,
        annualInterestRate: -1,
        tenureYears: 20,
      }),
    ).toMatch(/Interest rate/i);

    expect(
      validateAffordabilityInputs({
        monthlyNetIncome: -5000,
        existingMonthlyEmis: 0,
        availableDownPayment: 0,
        annualInterestRate: 8.5,
        tenureYears: 20,
      }),
    ).toMatch(/Monthly net income/i);

    const zeroRateEmi = calculateBuyerEmiSummary({
      propertyPrice: 10000000,
      downPaymentPercent: 20,
      annualInterestRate: 0,
      tenureYears: 10,
    });
    expect(zeroRateEmi.downPaymentAmount).toBe(2000000);
    expect(zeroRateEmi.principalLoanAmount).toBe(8000000);
    expect(zeroRateEmi.totalInterest).toBe(0);
    expect(zeroRateEmi.totalRepayment).toBe(8000000);
    expect(zeroRateEmi.monthlyEmi).toBe(Math.round(8000000 / 120));

    const zeroRateAffordability = calculateHomeLoanAffordability({
      monthlyNetIncome: 200000,
      existingMonthlyEmis: 10000,
      availableDownPayment: 1500000,
      annualInterestRate: 0,
      tenureYears: 10,
    });
    expect(zeroRateAffordability.maxMonthlyEmiCapacity).toBe(80000);
    expect(zeroRateAffordability.eligibleLoanAmount).toBe(80000 * 120);
    expect(zeroRateAffordability.maxAffordablePropertyBudget).toBe(80000 * 120 + 1500000);
  });

  it('renders EMICalculator and AffordabilityCalculator with validation, zero-rate support, and estimate labels', () => {
    render(
      <div>
        <EMICalculator defaultPrice={10000000} />
        <AffordabilityCalculator />
      </div>,
    );

    expect(screen.getAllByText(/^Financial Estimate$/i)).toHaveLength(2);
    expect(screen.getByTestId('emi-down-payment')).toHaveTextContent('Rs. 20 Lakh');

    // Switch EMI interest rate to 0%
    fireEvent.change(screen.getAllByLabelText(/Interest Rate/i)[0], {
      target: { value: '0' },
    });
    expect(screen.getByTestId('emi-total-interest')).toHaveTextContent('Rs. 0');
    expect(screen.getByTestId('emi-total-repayment')).toHaveTextContent('Rs. 80 Lakh');

    // Invalid negative income shows alert
    fireEvent.change(screen.getByLabelText(/Monthly Net Income \(INR\)/i), {
      target: { value: '-100' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Monthly net income/i);
  });

  it('displays purchase tracker, documentation checklist, milestone timeline, and purchase history', async () => {
    render(
      <MemoryRouter>
        <PurchaseTracker />
        <PurchaseHistory />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Documentation Checklist/i)).toBeInTheDocument();
    expect(
      screen.getByRole('list', { name: /Payment milestone timeline/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Booking: CONFIRMED/i)).toBeInTheDocument();
    expect(screen.getByText(/Purchase History \(/i)).toBeInTheDocument();

    // Empty state when no accepted offers exist
    usePropertyStore.setState({ offers: [] });

    render(
      <MemoryRouter>
        <PurchaseTracker />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/No active property purchases/i)).toBeInTheDocument();
  });

  it('calls GET /api/buyer/purchases, /:id, and /:id/milestones when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { items: [], count: 0 } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { id: 'pur-1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { purchaseId: 'pur-1', milestones: [], completedCount: 0, totalCount: 0 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await purchasesService.listPurchases(false);
    await purchasesService.getPurchaseById('pur-1', false);
    await purchasesService.getPurchaseMilestones('pur-1', false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/buyer/purchases'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/buyer/purchases/pur-1'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/buyer/purchases/pur-1/milestones'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
