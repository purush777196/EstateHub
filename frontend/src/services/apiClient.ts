export const ENV_CONFIG = {
  appName: import.meta.env.VITE_APP_NAME || 'EstateHub',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  aiApiBaseUrl: import.meta.env.VITE_AI_API_BASE_URL || 'http://localhost:8000',
  useMockApi: import.meta.env.VITE_USE_MOCK_API !== 'false',
  requestTimeoutMs: 10000,
};

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
  pagination?: PaginationMeta;
  errors?: ApiErrorDetail[];
  error?: string;
  statusCode?: number;
  source: 'MOCK' | 'API';
}

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  bypassMockGuard?: boolean;
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return (
      window.sessionStorage.getItem('estatehub-auth-token') ||
      window.localStorage.getItem('estatehub-auth-token')
    );
  } catch {
    return null;
  }
}

export class ApiClient {
  private baseUrl: string;
  private defaultTimeoutMs: number;

  constructor(baseUrl: string, defaultTimeoutMs = ENV_CONFIG.requestTimeoutMs) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.defaultTimeoutMs = defaultTimeoutMs;
  }

  async request<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    if (ENV_CONFIG.useMockApi && !options?.bypassMockGuard) {
      return {
        success: false,
        error: 'Mock API mode is enabled; use domain mock service methods.',
        source: 'MOCK',
      };
    }

    const controller = new AbortController();
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);
    const token = getAuthToken();

    try {
      const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
      const response = await fetch(`${this.baseUrl}${normalizedPath}`, {
        ...options,
        signal: options?.signal ?? controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options?.headers,
        },
      });

      const contentType = response.headers.get('content-type') || '';
      const parsedBody = contentType.includes('application/json')
        ? ((await response.json()) as {
            success?: boolean;
            message?: string;
            data?: T;
            pagination?: PaginationMeta;
            errors?: ApiErrorDetail[];
          })
        : null;

      if (!response.ok) {
        return {
          success: false,
          statusCode: response.status,
          message: parsedBody?.message,
          errors: parsedBody?.errors,
          error:
            parsedBody?.message ||
            `Backend endpoint ${normalizedPath} returned HTTP ${response.status}`,
          source: 'API',
        };
      }

      const payload = parsedBody && 'data' in parsedBody ? parsedBody.data : (parsedBody as unknown as T);
      return {
        success: true,
        statusCode: response.status,
        message: parsedBody?.message,
        data: payload,
        pagination: parsedBody?.pagination,
        source: 'API',
      };
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      return {
        success: false,
        error: isTimeout
          ? `Request to ${endpoint} timed out after ${timeoutMs}ms.`
          : err instanceof Error
          ? `Backend unavailable at ${this.baseUrl}${endpoint}: ${err.message}`
          : 'Backend service unavailable.',
        source: 'API',
      };
    } finally {
      globalThis.clearTimeout(timeoutId);
    }
  }

  get<T>(endpoint: string, options?: RequestOptions) {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  post<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  put<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  patch<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  delete<T>(endpoint: string, options?: RequestOptions) {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }
}

export const backendApiClient = new ApiClient(ENV_CONFIG.apiBaseUrl);
export const springApiClient = backendApiClient;
export const aiApiClient = new ApiClient(ENV_CONFIG.aiApiBaseUrl);
