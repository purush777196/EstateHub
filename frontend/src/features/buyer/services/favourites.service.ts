import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { mapBackendPropertyToUi, type BackendPropertyRecord } from '@/services';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

export interface FavouritesListPayload {
  items: Property[];
  count: number;
}

interface BackendFavouritesResponse {
  items: BackendPropertyRecord[];
  count: number;
}

function addSavedIdToStore(propertyId: string): boolean {
  const current = usePreferenceStore.getState().savedPropertyIds;
  if (current.includes(propertyId)) {
    return false;
  }
  usePreferenceStore.setState({
    savedPropertyIds: [propertyId, ...current],
  });
  return true;
}

function removeSavedIdFromStore(propertyId: string): boolean {
  const current = usePreferenceStore.getState().savedPropertyIds;
  if (!current.includes(propertyId)) {
    return false;
  }
  usePreferenceStore.setState({
    savedPropertyIds: current.filter((id) => id !== propertyId),
  });
  return true;
}

export const favouritesService = {
  async getFavourites(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<FavouritesListPayload>> {
    if (!useMock) {
      const res = await backendApiClient.get<BackendFavouritesResponse>(
        '/buyer/favourites',
        { bypassMockGuard: true },
      );
      if (!res.success || !res.data) {
        return {
          success: false,
          statusCode: res.statusCode,
          error: res.error,
          errors: res.errors,
          source: 'API',
        };
      }

      const items = res.data.items.map(mapBackendPropertyToUi);
      usePreferenceStore.setState({
        savedPropertyIds: Array.from(new Set(items.map((item) => item.id))),
      });

      return {
        success: true,
        message: res.message,
        data: {
          items,
          count: typeof res.data.count === 'number' ? res.data.count : items.length,
        },
        source: 'API',
      };
    }

    const uniqueIds = Array.from(new Set(usePreferenceStore.getState().savedPropertyIds));
    const propertyMap = new Map(
      usePropertyStore.getState().properties.map((prop) => [prop.id, prop]),
    );
    const items = uniqueIds
      .map((id) => propertyMap.get(id))
      .filter((prop): prop is Property => Boolean(prop));

    return {
      success: true,
      data: {
        items,
        count: items.length,
      },
      source: 'MOCK',
    };
  },

  async addFavourite(
    propertyId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ propertyId: string }>> {
    if (!useMock) {
      const res = await backendApiClient.post<{ propertyId: string }>(
        `/buyer/favourites/${encodeURIComponent(propertyId)}`,
        undefined,
        { bypassMockGuard: true },
      );
      if (res.success) {
        addSavedIdToStore(propertyId);
        return {
          success: true,
          statusCode: res.statusCode,
          message: res.message ?? 'Property added to favourites',
          data: { propertyId },
          source: 'API',
        };
      }
      if (res.statusCode === 409) {
        addSavedIdToStore(propertyId);
      }
      return {
        success: false,
        statusCode: res.statusCode,
        error: res.error ?? 'Failed to add property to favourites',
        errors: res.errors,
        source: 'API',
      };
    }

    const added = addSavedIdToStore(propertyId);
    if (!added) {
      return {
        success: false,
        statusCode: 409,
        error: 'Property is already in your favourites',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      statusCode: 201,
      message: 'Property added to favourites',
      data: { propertyId },
      source: 'MOCK',
    };
  },

  async removeFavourite(
    propertyId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ propertyId: string }>> {
    if (!useMock) {
      const res = await backendApiClient.delete<{ propertyId: string }>(
        `/buyer/favourites/${encodeURIComponent(propertyId)}`,
        { bypassMockGuard: true },
      );
      if (res.success) {
        removeSavedIdFromStore(propertyId);
        return {
          success: true,
          statusCode: res.statusCode,
          message: res.message ?? 'Property removed from favourites',
          data: { propertyId },
          source: 'API',
        };
      }
      return {
        success: false,
        statusCode: res.statusCode,
        error: res.error ?? 'Failed to remove property from favourites',
        errors: res.errors,
        source: 'API',
      };
    }

    const removed = removeSavedIdFromStore(propertyId);
    if (!removed) {
      return {
        success: false,
        statusCode: 404,
        error: 'Favourite property not found',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      statusCode: 200,
      message: 'Property removed from favourites',
      data: { propertyId },
      source: 'MOCK',
    };
  },
};
