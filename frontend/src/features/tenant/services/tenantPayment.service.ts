import {
  backendApiClient,
  ENV_CONFIG,
  getAuthToken,
  type ApiResponse,
} from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { FinancialTransaction } from '@/types';

export type RentPaymentStatus = 'PENDING' | 'SUCCESSFUL' | 'FAILED';

export interface TenantRentPaymentDto {
  id: string;
  agreementId: string;
  propertyId: string;
  propertyTitle: string;
  propertyAddress: string;
  propertyCity: string;
  tenantId: string;
  tenantName: string;
  ownerId: string;
  ownerName: string;
  amount: number;
  currency: string;
  billingMonth: string;
  dueDate: string;
  paymentMethod: string;
  status: RentPaymentStatus;
  transactionRef: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  receiptNumber: string | null;
  receiptEligible: boolean;
  failureReason: string | null;
  paidAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface RentPaymentSummary {
  activeLeaseId: string | null;
  propertyTitle: string | null;
  ownerName: string | null;
  monthlyRent: number;
  monthlyRentDue: number;
  currentBillingMonth: string;
  upcomingBillingMonth: string;
  upcomingDueDate: string;
  currentMonthPaid: boolean;
  pendingCount: number;
  successfulCount: number;
  failedCount: number;
}

export interface TenantPaymentsListPayload {
  items: TenantRentPaymentDto[];
  count: number;
  summary: RentPaymentSummary;
}

export interface InitiateRentPaymentPayload {
  agreementId: string;
  billingMonth: string;
  paymentMethod: 'UPI' | 'CARD' | 'NETBANKING';
  idempotencyKey: string;
}

export interface InitiateRentPaymentResult {
  reused: boolean;
  payment: TenantRentPaymentDto;
  razorpaySandbox: {
    mode: 'SANDBOX';
    keyId?: string;
    orderId: string;
    amountInPaise: number;
    currency: string;
  } | null;
}

export interface RentPaymentReceiptDto {
  receiptNumber: string;
  transactionRef: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  agreementId: string;
  propertyTitle: string;
  propertyAddress: string;
  tenantName: string;
  ownerName: string;
  billingMonth: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  paidAt: string | null;
  verifiedAt: string | null;
  sandboxMode: boolean;
}

const mockIdempotencyCache = new Map<string, InitiateRentPaymentResult>();

function mapStoreStatus(
  status: FinancialTransaction['status'],
): RentPaymentStatus {
  if (status === 'COMPLETED') return 'SUCCESSFUL';
  if (status === 'FAILED') return 'FAILED';
  return 'PENDING';
}

function getCurrentBillingMonth(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getNextBillingMonth(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  return m === 12
    ? `${y + 1}-01`
    : `${y}-${String(m + 1).padStart(2, '0')}`;
}

function mapStoreTxnToPaymentDto(txn: FinancialTransaction): TenantRentPaymentDto {
  const status = mapStoreStatus(txn.status);
  const receiptEligible = status === 'SUCCESSFUL';
  const agreement = usePropertyStore
    .getState()
    .rentalAgreements.find((a) => a.propertyId === txn.propertyId);

  return {
    id: txn.id,
    agreementId: agreement?.id ?? 'ragr-001',
    propertyId: txn.propertyId ?? '',
    propertyTitle: txn.propertyTitle ?? agreement?.propertyTitle ?? 'Rental Unit',
    propertyAddress: agreement?.propertyAddress ?? '',
    propertyCity: '',
    tenantId: txn.payerId,
    tenantName: txn.payerName,
    ownerId: txn.payeeId,
    ownerName: txn.payeeName,
    amount: txn.amount,
    currency: 'INR',
    billingMonth: txn.date.slice(0, 7),
    dueDate: `${txn.date.slice(0, 7)}-05`,
    paymentMethod: txn.paymentMethod,
    status,
    transactionRef: txn.referenceCode,
    razorpayOrderId: `order_sandbox_${txn.id.replace(/[^a-zA-Z0-9]/g, '')}`,
    razorpayPaymentId: receiptEligible
      ? `pay_sandbox_${txn.id.replace(/[^a-zA-Z0-9]/g, '')}`
      : null,
    receiptNumber: receiptEligible ? `RCPT-${txn.referenceCode}` : null,
    receiptEligible,
    failureReason: status === 'FAILED' ? 'Simulated sandbox bank timeout' : null,
    paidAt: receiptEligible ? txn.date : null,
    verifiedAt: receiptEligible ? txn.date : null,
    createdAt: txn.date,
  };
}

function buildMockPdfBlob(receipt: RentPaymentReceiptDto): Blob {
  const lines = [
    'ESTATEHUB - VERIFIED RENT PAYMENT RECEIPT (SANDBOX)',
    `Receipt Number: ${receipt.receiptNumber}`,
    `Transaction Reference: ${receipt.transactionRef}`,
    `Razorpay Order ID: ${receipt.razorpayOrderId ?? 'N/A'}`,
    `Razorpay Payment ID: ${receipt.razorpayPaymentId ?? 'N/A'}`,
    `Property: ${receipt.propertyTitle}`,
    `Tenant: ${receipt.tenantName}`,
    `Owner: ${receipt.ownerName}`,
    `Billing Period: ${receipt.billingMonth}`,
    `Amount Paid: INR ${receipt.amount.toLocaleString('en-IN')}`,
    `Payment Method: ${receipt.paymentMethod}`,
    `Paid At: ${receipt.paidAt ?? 'Verified'}`,
  ];
  const content = lines.join('\n');
  return new Blob([`%PDF-1.4\n% ${content}\n%%EOF\n`], {
    type: 'application/pdf',
  });
}

function triggerPdfDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const tenantPaymentService = {
  async listPayments(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TenantPaymentsListPayload>> {
    if (!useMock) {
      return backendApiClient.get<TenantPaymentsListPayload>(
        '/tenant/payments',
        { bypassMockGuard: true },
      );
    }

    const store = usePropertyStore.getState();
    const rentTxns = store.transactions
      .filter((t) => t.type === 'RENT')
      .map(mapStoreTxnToPaymentDto);
    const activeLease =
      store.rentalAgreements.find(
        (a) =>
          a.status === 'ACTIVE' ||
          a.status === 'EXPIRING_SOON' ||
          a.status === 'RENEWAL_REQUESTED',
      ) ?? store.rentalAgreements[0] ?? null;

    const currentBillingMonth = getCurrentBillingMonth();
    const currentMonthPaid = activeLease
      ? rentTxns.some(
          (p) =>
            p.agreementId === activeLease.id &&
            p.billingMonth === currentBillingMonth &&
            p.status === 'SUCCESSFUL',
        )
      : false;
    const upcomingBillingMonth = currentMonthPaid
      ? getNextBillingMonth(currentBillingMonth)
      : currentBillingMonth;

    return {
      success: true,
      data: {
        items: rentTxns,
        count: rentTxns.length,
        summary: {
          activeLeaseId: activeLease?.id ?? null,
          propertyTitle: activeLease?.propertyTitle ?? null,
          ownerName: activeLease?.ownerName ?? null,
          monthlyRent: activeLease?.monthlyRent ?? 0,
          monthlyRentDue: activeLease
            ? currentMonthPaid
              ? 0
              : activeLease.monthlyRent
            : 0,
          currentBillingMonth,
          upcomingBillingMonth,
          upcomingDueDate: `${upcomingBillingMonth}-05`,
          currentMonthPaid,
          pendingCount: rentTxns.filter((p) => p.status === 'PENDING').length,
          successfulCount: rentTxns.filter((p) => p.status === 'SUCCESSFUL')
            .length,
          failedCount: rentTxns.filter((p) => p.status === 'FAILED').length,
        },
      },
      source: 'MOCK',
    };
  },

  async initiateRentPayment(
    payload: InitiateRentPaymentPayload,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<InitiateRentPaymentResult>> {
    if (!useMock) {
      return backendApiClient.post<InitiateRentPaymentResult>(
        '/tenant/payments/initiate',
        payload,
        { bypassMockGuard: true },
      );
    }

    const cached = mockIdempotencyCache.get(payload.idempotencyKey);
    if (cached) {
      return {
        success: true,
        statusCode: 200,
        data: { ...cached, reused: true },
        message: 'Existing sandbox payment initiation returned (idempotent replay).',
        source: 'MOCK',
      };
    }

    const store = usePropertyStore.getState();
    const agreement = store.rentalAgreements.find(
      (a) => a.id === payload.agreementId,
    );
    if (!agreement) {
      return {
        success: false,
        statusCode: 404,
        error: 'Rental agreement not found.',
        source: 'MOCK',
      };
    }

    if (agreement.status === 'EXPIRED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Rent payments can only be initiated for active rental agreements.',
        source: 'MOCK',
      };
    }

    const duplicatePaid = store.transactions.some(
      (t) =>
        t.type === 'RENT' &&
        t.propertyId === agreement.propertyId &&
        t.date.slice(0, 7) === payload.billingMonth &&
        (t.status === 'COMPLETED' || t.status === 'PENDING'),
    );
    if (duplicatePaid) {
      return {
        success: false,
        statusCode: 409,
        error: `Rent for billing period ${payload.billingMonth} has already been paid or initiated.`,
        source: 'MOCK',
      };
    }

    const currentUser = useAuthStore.getState().currentUser;
    const res = store.recordSimulatedPayment({
      type: 'RENT',
      propertyId: agreement.propertyId,
      propertyTitle: agreement.propertyTitle,
      payerId: currentUser?.id ?? agreement.tenantId,
      payerName: currentUser?.name ?? agreement.tenantName,
      payeeId: agreement.ownerId,
      payeeName: agreement.ownerName,
      amount: agreement.monthlyRent,
      paymentMethod: payload.paymentMethod,
      description: `Razorpay Sandbox rent payment (${payload.billingMonth}) for ${agreement.propertyTitle}`,
    });

    if (!res.ok || !res.data) {
      return {
        success: false,
        statusCode: 400,
        error: res.message,
        source: 'MOCK',
      };
    }

    const dto = {
      ...mapStoreTxnToPaymentDto(res.data),
      agreementId: agreement.id,
      billingMonth: payload.billingMonth,
      dueDate: `${payload.billingMonth}-05`,
    };

    const result: InitiateRentPaymentResult = {
      reused: false,
      payment: dto,
      razorpaySandbox: {
        mode: 'SANDBOX',
        orderId: dto.razorpayOrderId ?? `order_sandbox_${dto.id}`,
        amountInPaise: Math.round(dto.amount * 100),
        currency: 'INR',
      },
    };
    mockIdempotencyCache.set(payload.idempotencyKey, result);

    return {
      success: true,
      statusCode: 201,
      data: result,
      message: `Razorpay Sandbox payment initiated (${dto.transactionRef}).`,
      source: 'MOCK',
    };
  },

  async getPaymentReceipt(
    paymentId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<RentPaymentReceiptDto>> {
    if (!useMock) {
      return backendApiClient.get<RentPaymentReceiptDto>(
        `/tenant/payments/${paymentId}/receipt`,
        { bypassMockGuard: true },
      );
    }

    const txn = usePropertyStore
      .getState()
      .transactions.find((t) => t.id === paymentId && t.type === 'RENT');
    if (!txn) {
      return {
        success: false,
        statusCode: 404,
        error: 'Rent payment record not found.',
        source: 'MOCK',
      };
    }

    const dto = mapStoreTxnToPaymentDto(txn);
    if (dto.status !== 'SUCCESSFUL' || !dto.receiptEligible) {
      return {
        success: false,
        statusCode: 400,
        error: 'Payment receipt can only be issued after verified payment success.',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      data: {
        receiptNumber: dto.receiptNumber ?? `RCPT-${dto.transactionRef}`,
        transactionRef: dto.transactionRef,
        razorpayOrderId: dto.razorpayOrderId,
        razorpayPaymentId: dto.razorpayPaymentId,
        agreementId: dto.agreementId,
        propertyTitle: dto.propertyTitle,
        propertyAddress: dto.propertyAddress,
        tenantName: dto.tenantName,
        ownerName: dto.ownerName,
        billingMonth: dto.billingMonth,
        amount: dto.amount,
        currency: dto.currency,
        paymentMethod: dto.paymentMethod,
        paidAt: dto.paidAt,
        verifiedAt: dto.verifiedAt,
        sandboxMode: true,
      },
      source: 'MOCK',
    };
  },

  async downloadReceiptPdf(
    paymentId: string,
    receiptNumber?: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ fileName: string }>> {
    if (!useMock) {
      const token = getAuthToken();
      const base = ENV_CONFIG.apiBaseUrl.replace(/\/$/, '');
      try {
        const res = await fetch(
          `${base}/tenant/payments/${paymentId}/receipt?format=pdf`,
          {
            method: 'GET',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            credentials: 'include',
          },
        );

        if (!res.ok) {
          let errorMessage = 'Unable to download rent payment receipt PDF.';
          try {
            const payload = (await res.json()) as { message?: string };
            if (payload.message) errorMessage = payload.message;
          } catch {
            // Ignore non-JSON errors
          }
          return {
            success: false,
            statusCode: res.status,
            error: errorMessage,
            source: 'API',
          };
        }

        const blob = await res.blob();
        const fileName = `${receiptNumber ?? `rent-receipt-${paymentId.slice(0, 8)}`}.pdf`;
        triggerPdfDownload(blob, fileName);
        return {
          success: true,
          statusCode: 200,
          data: { fileName },
          source: 'API',
        };
      } catch {
        return {
          success: false,
          statusCode: 500,
          error: 'Network error while downloading payment receipt PDF.',
          source: 'API',
        };
      }
    }

    const receiptRes = await this.getPaymentReceipt(paymentId, true);
    if (!receiptRes.success || !receiptRes.data) {
      return {
        success: false,
        statusCode: receiptRes.statusCode,
        error: receiptRes.error,
        source: 'MOCK',
      };
    }

    const fileName = `${receiptRes.data.receiptNumber}.pdf`;
    triggerPdfDownload(buildMockPdfBlob(receiptRes.data), fileName);
    return {
      success: true,
      statusCode: 200,
      data: { fileName },
      source: 'MOCK',
    };
  },
};
