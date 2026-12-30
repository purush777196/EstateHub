export interface EmiCalculationInput {
  propertyPrice: number;
  downPaymentPercent: number;
  annualInterestRate: number;
  tenureYears: number;
}

export interface EmiCalculationResult {
  propertyPrice: number;
  downPaymentPercent: number;
  downPaymentAmount: number;
  principalLoanAmount: number;
  monthlyEmi: number;
  totalInterest: number;
  totalRepayment: number;
  estimatedStampDutyAndReg: number;
  totalUpfrontCash: number;
}

export interface AffordabilityInput {
  monthlyNetIncome: number;
  existingMonthlyEmis: number;
  availableDownPayment: number;
  annualInterestRate: number;
  tenureYears: number;
  maxDtiPercent?: number;
}

export interface AffordabilityResult {
  maxMonthlyEmiCapacity: number;
  eligibleLoanAmount: number;
  maxAffordablePropertyBudget: number;
  dtiPercentUsed: number;
  exceedsDtiLimit: boolean;
}

export function validateEmiInputs(input: EmiCalculationInput): string | null {
  if (!Number.isFinite(input.propertyPrice) || input.propertyPrice <= 0) {
    return 'Property price must be greater than Rs. 0.';
  }
  if (
    !Number.isFinite(input.downPaymentPercent) ||
    input.downPaymentPercent < 0 ||
    input.downPaymentPercent > 90
  ) {
    return 'Down payment percentage must be between 0% and 90%.';
  }
  if (
    !Number.isFinite(input.annualInterestRate) ||
    input.annualInterestRate < 0 ||
    input.annualInterestRate > 30
  ) {
    return 'Interest rate must be between 0% and 30% p.a.';
  }
  if (
    !Number.isFinite(input.tenureYears) ||
    input.tenureYears < 1 ||
    input.tenureYears > 40
  ) {
    return 'Loan tenure must be between 1 and 40 years.';
  }
  return null;
}

export function validateAffordabilityInputs(input: AffordabilityInput): string | null {
  if (!Number.isFinite(input.monthlyNetIncome) || input.monthlyNetIncome <= 0) {
    return 'Monthly net income must be greater than Rs. 0.';
  }
  if (!Number.isFinite(input.existingMonthlyEmis) || input.existingMonthlyEmis < 0) {
    return 'Existing monthly EMIs cannot be negative.';
  }
  if (!Number.isFinite(input.availableDownPayment) || input.availableDownPayment < 0) {
    return 'Available down payment cannot be negative.';
  }
  if (
    !Number.isFinite(input.annualInterestRate) ||
    input.annualInterestRate < 0 ||
    input.annualInterestRate > 30
  ) {
    return 'Interest rate must be between 0% and 30% p.a.';
  }
  if (
    !Number.isFinite(input.tenureYears) ||
    input.tenureYears < 1 ||
    input.tenureYears > 40
  ) {
    return 'Loan tenure must be between 1 and 40 years.';
  }
  return null;
}

export function calculateBuyerEmiSummary(
  input: EmiCalculationInput,
): EmiCalculationResult {
  const propertyPrice = Math.max(0, Math.round(input.propertyPrice));
  const downPaymentPercent = Math.min(90, Math.max(0, input.downPaymentPercent));
  const downPaymentAmount = Math.round((propertyPrice * downPaymentPercent) / 100);
  const principalLoanAmount = Math.max(0, propertyPrice - downPaymentAmount);
  const months = Math.max(1, Math.round(input.tenureYears * 12));
  const monthlyRate = Math.max(0, input.annualInterestRate) / 12 / 100;

  let monthlyEmi = 0;
  let totalRepayment = principalLoanAmount;
  let totalInterest = 0;

  if (principalLoanAmount > 0) {
    if (monthlyRate === 0) {
      monthlyEmi = Math.round(principalLoanAmount / months);
      totalRepayment = principalLoanAmount;
      totalInterest = 0;
    } else {
      const factor = Math.pow(1 + monthlyRate, months);
      monthlyEmi = Math.round(
        (principalLoanAmount * monthlyRate * factor) / (factor - 1),
      );
      totalRepayment = monthlyEmi * months;
      totalInterest = Math.max(0, totalRepayment - principalLoanAmount);
    }
  }

  // Indicative 7% stamp duty + registration estimate (clearly labeled as estimate in UI)
  const estimatedStampDutyAndReg = Math.round(propertyPrice * 0.07);
  const totalUpfrontCash = downPaymentAmount + estimatedStampDutyAndReg;

  return {
    propertyPrice,
    downPaymentPercent,
    downPaymentAmount,
    principalLoanAmount,
    monthlyEmi,
    totalInterest,
    totalRepayment,
    estimatedStampDutyAndReg,
    totalUpfrontCash,
  };
}

export function calculateHomeLoanAffordability(
  input: AffordabilityInput,
): AffordabilityResult {
  const dtiPercentUsed = input.maxDtiPercent ?? 45;
  const maxAllowedTotalEmi = (input.monthlyNetIncome * dtiPercentUsed) / 100;
  const exceedsDtiLimit = input.existingMonthlyEmis >= maxAllowedTotalEmi;
  const maxMonthlyEmiCapacity = Math.max(
    0,
    Math.round(maxAllowedTotalEmi - input.existingMonthlyEmis),
  );

  const months = Math.max(1, Math.round(input.tenureYears * 12));
  const monthlyRate = Math.max(0, input.annualInterestRate) / 12 / 100;

  let eligibleLoanAmount = 0;
  if (maxMonthlyEmiCapacity > 0) {
    if (monthlyRate === 0) {
      eligibleLoanAmount = Math.round(maxMonthlyEmiCapacity * months);
    } else {
      const factor = Math.pow(1 + monthlyRate, months);
      eligibleLoanAmount = Math.round(
        (maxMonthlyEmiCapacity * (factor - 1)) / (monthlyRate * factor),
      );
    }
  }

  const downPayment = Math.max(0, Math.round(input.availableDownPayment));
  const maxAffordablePropertyBudget = eligibleLoanAmount + downPayment;

  return {
    maxMonthlyEmiCapacity,
    eligibleLoanAmount,
    maxAffordablePropertyBudget,
    dtiPercentUsed,
    exceedsDtiLimit,
  };
}
