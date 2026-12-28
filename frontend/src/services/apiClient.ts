export const ENV_CONFIG = {
  appName: import.meta.env.VITE_APP_NAME || 'EstateHub',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api',
  aiApiBaseUrl: import.meta.env.VITE_AI_API_BASE_URL || 'http://localhost:8000',
  useMockApi: import.meta.env.VITE_USE_MOCK_API !== 'false',
};

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  source: 'MOCK' | 'API';
}

export class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  async request<T>(endpoint: string, options?: RequestInit): Promise<ApiResponse<T>> {
    if (ENV_CONFIG.useMockApi) {
      return {
        success: false,
        error: 'Mock API mode is enabled; use domain mock service methods.',
        source: 'MOCK',
      };
    }

    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        headers: {
          'Content-Type': 'application/json',
          ...options?.headers,
        },
        ...options,
      });

      if (!response.ok) {
        return {
          success: false,
          error: `Backend endpoint ${endpoint} returned HTTP ${response.status}`,
          source: 'API',
        };
      }

      const data = (await response.json()) as T;
      return { success: true, data, source: 'API' };
    } catch (err) {
      return {
        success: false,
        error:
          err instanceof Error
            ? `Backend unavailable at ${this.baseUrl}${endpoint}: ${err.message}`
            : 'Backend service unavailable.',
        source: 'API',
      };
    }
  }
}

export const springApiClient = new ApiClient(ENV_CONFIG.apiBaseUrl);
export const aiApiClient = new ApiClient(ENV_CONFIG.aiApiBaseUrl);
