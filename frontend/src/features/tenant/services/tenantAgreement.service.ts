import {
  backendApiClient,
  ENV_CONFIG,
  getAuthToken,
  type ApiResponse,
} from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';
import type { RentalAgreement } from '@/types';

export type AgreementFilterStatus =
  | 'ALL'
  | 'ACTIVE'
  | 'EXPIRING_SOON'
  | 'EXPIRED'
  | 'RENEWAL_REQUESTED';

export interface TenantRentalAgreementDto
  extends Omit<RentalAgreement, 'documentName'> {
  propertyCity?: string;
  propertyLocality?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  hasDocument: boolean;
  documentName: string | null;
  remainingDays: number;
  totalDays: number;
  remainingDurationLabel: string;
}

export interface TenantAgreementsListPayload {
  items: TenantRentalAgreementDto[];
  count: number;
}

export function calculateRemainingLeaseDuration(
  startDateStr: string,
  endDateStr: string,
  status: string,
  now = new Date(),
) {
  const startMs = Date.parse(`${startDateStr.slice(0, 10)}T00:00:00.000Z`);
  const endMs = Date.parse(`${endDateStr.slice(0, 10)}T00:00:00.000Z`);
  const todayMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { totalDays: 0, remainingDays: 0, remainingDurationLabel: 'Unavailable' };
  }

  const totalDays = Math.max(0, Math.round((endMs - startMs) / 86_400_000));

  if (status === 'EXPIRED' || status === 'TERMINATED' || endMs < todayMs) {
    return {
      totalDays,
      remainingDays: 0,
      remainingDurationLabel: status === 'TERMINATED' ? 'Terminated' : 'Expired',
    };
  }

  const remainingDays = Math.max(0, Math.round((endMs - todayMs) / 86_400_000));
  if (remainingDays === 0) {
    return { totalDays, remainingDays: 0, remainingDurationLabel: 'Ends today' };
  }

  if (remainingDays < 30) {
    return {
      totalDays,
      remainingDays,
      remainingDurationLabel: `${remainingDays} day${remainingDays === 1 ? '' : 's'} remaining`,
    };
  }

  const months = Math.floor(remainingDays / 30);
  const days = remainingDays % 30;
  return {
    totalDays,
    remainingDays,
    remainingDurationLabel:
      days > 0
        ? `${months} mo ${days}d remaining`
        : `${months} month${months === 1 ? '' : 's'} remaining`,
  };
}

function normalizeAgreementDto(
  agr:
    | RentalAgreement
    | (Omit<RentalAgreement, 'documentName'> & Partial<TenantRentalAgreementDto>),
): TenantRentalAgreementDto {
  const duration =
    'remainingDays' in agr &&
    typeof agr.remainingDays === 'number' &&
    'remainingDurationLabel' in agr &&
    agr.remainingDurationLabel
      ? {
          totalDays: agr.totalDays ?? 0,
          remainingDays: agr.remainingDays,
          remainingDurationLabel: agr.remainingDurationLabel,
        }
      : calculateRemainingLeaseDuration(agr.startDate, agr.endDate, agr.status);

  const hasDocument =
    'hasDocument' in agr && typeof agr.hasDocument === 'boolean'
      ? agr.hasDocument
      : Boolean(agr.documentUrl);

  return {
    ...agr,
    hasDocument,
    documentName:
      agr.documentName ?? (hasDocument ? `agreement-${agr.id}.pdf` : null),
    totalDays: duration.totalDays,
    remainingDays: duration.remainingDays,
    remainingDurationLabel: duration.remainingDurationLabel,
  };
}

function triggerBrowserDownload(url: string, fileName: string) {
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const tenantAgreementService = {
  async listAgreements(
    params: { status?: AgreementFilterStatus; search?: string } = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TenantAgreementsListPayload>> {
    if (!useMock) {
      const qs = new URLSearchParams();
      if (params.status && params.status !== 'ALL') {
        qs.set('status', params.status);
      }
      if (params.search?.trim()) {
        qs.set('search', params.search.trim());
      }
      const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
      const res = await backendApiClient.get<TenantAgreementsListPayload>(
        `/tenant/agreements${querySuffix}`,
        { bypassMockGuard: true },
      );

      if (!res.success || !res.data) {
        return res;
      }

      return {
        ...res,
        data: {
          items: res.data.items.map(normalizeAgreementDto),
          count: res.data.items.length,
        },
      };
    }

    const storeItems = usePropertyStore.getState().rentalAgreements.map(normalizeAgreementDto);
    const q = params.search?.trim().toLowerCase() ?? '';
    const filtered = storeItems.filter((agr) => {
      if (params.status && params.status !== 'ALL' && agr.status !== params.status) {
        return false;
      }
      if (!q) return true;
      return (
        agr.propertyTitle.toLowerCase().includes(q) ||
        agr.propertyAddress.toLowerCase().includes(q) ||
        agr.ownerName.toLowerCase().includes(q) ||
        agr.id.toLowerCase().includes(q)
      );
    });

    return {
      success: true,
      data: {
        items: filtered,
        count: filtered.length,
      },
      source: 'MOCK',
    };
  },

  async getAgreementDetails(
    agreementId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<TenantRentalAgreementDto>> {
    if (!useMock) {
      const res = await backendApiClient.get<TenantRentalAgreementDto>(
        `/tenant/agreements/${agreementId}`,
        { bypassMockGuard: true },
      );
      if (!res.success || !res.data) return res;
      return {
        ...res,
        data: normalizeAgreementDto(res.data),
      };
    }

    const found = usePropertyStore
      .getState()
      .rentalAgreements.find((a) => a.id === agreementId);

    if (!found) {
      return {
        success: false,
        statusCode: 404,
        error: 'Rental agreement not found.',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      data: normalizeAgreementDto(found),
      source: 'MOCK',
    };
  },

  async downloadAgreementPdf(
    agreementId: string,
    fileName?: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ fileName: string }>> {
    if (!useMock) {
      const token = getAuthToken();
      const base = ENV_CONFIG.apiBaseUrl.replace(/\/$/, '');
      try {
        const res = await fetch(`${base}/tenant/agreements/${agreementId}/download`, {
          method: 'GET',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          credentials: 'include',
        });

        if (!res.ok) {
          let errorMessage = 'Unable to download authorized rental agreement PDF.';
          try {
            const payload = (await res.json()) as { message?: string };
            if (payload.message) errorMessage = payload.message;
          } catch {
            // Non-JSON error response
          }
          return {
            success: false,
            statusCode: res.status,
            error: errorMessage,
            source: 'API',
          };
        }

        const blob = await res.blob();
        const safeName = fileName ?? `rental-agreement-${agreementId.slice(0, 8)}.pdf`;
        const objectUrl = URL.createObjectURL(blob);
        triggerBrowserDownload(objectUrl, safeName);
        URL.revokeObjectURL(objectUrl);

        return {
          success: true,
          statusCode: res.status,
          data: { fileName: safeName },
          message: 'Agreement PDF download started.',
          source: 'API',
        };
      } catch {
        return {
          success: false,
          statusCode: 500,
          error: 'Network error while downloading agreement PDF.',
          source: 'API',
        };
      }
    }

    const found = usePropertyStore
      .getState()
      .rentalAgreements.find((a) => a.id === agreementId);

    if (!found) {
      return {
        success: false,
        statusCode: 404,
        error: 'Rental agreement not found.',
        source: 'MOCK',
      };
    }

    if (!found.documentUrl) {
      return {
        success: false,
        statusCode: 404,
        error: 'Authorized rental agreement PDF is not uploaded for this lease yet.',
        source: 'MOCK',
      };
    }

    const resolvedName = found.documentName ?? fileName ?? `agreement-${found.id}.pdf`;
    triggerBrowserDownload(found.documentUrl, resolvedName);
    return {
      success: true,
      statusCode: 200,
      data: { fileName: resolvedName },
      message: 'Agreement PDF download started.',
      source: 'MOCK',
    };
  },
};
