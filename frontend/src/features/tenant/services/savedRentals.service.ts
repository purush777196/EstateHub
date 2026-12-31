import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { mapBackendPropertyToUi, type BackendPropertyRecord } from '@/services';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

export interface SavedRentalItem extends Property {
  isAvailable: boolean;
  savedAt?: string;
}

export interface SavedRentalsListPayload {
  items: SavedRentalItem[];
  count: number;
}

interface BackendSavedRentalRecord extends BackendPropertyRecord {
  savedAt?: string;
  isAvailable?: boolean;
}

interface BackendSavedRentalsResponse {
  items: BackendSavedRentalRecord[];
  count: number;
}

function addSavedRentalIdToStore(propertyId: string): boolean {
  const current = usePreferenceStore.getState().savedPropertyIds;
  if (current.includes(propertyId)) return false;
  usePreferenceStore.setState({ savedPropertyIds: [propertyId, ...current] });
  return true;
}

function removeSavedRentalIdFromStore(propertyId: string): boolean {
  const current = usePreferenceStore.getState().savedPropertyIds;
  if (!current.includes(propertyId)) return false;
  usePreferenceStore.setState({
    savedPropertyIds: current.filter((id) => id !== propertyId),
  });
  return true;
}

export const savedRentalsService = {
  async listSavedRentals(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<SavedRentalsListPayload>> {
    if (!useMock) {
      const res = await backendApiClient.get<BackendSavedRentalsResponse>(
        '/tenant/saved-rentals',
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

      const items: SavedRentalItem[] = res.data.items.map((raw) => {
        const mapped = mapBackendPropertyToUi(raw);
        return {
          ...mapped,
          savedAt: raw.savedAt,
          isAvailable:
            raw.isAvailable ?? mapped.listingStatus === 'PUBLISHED',
        };
      });

      const currentSaved = usePreferenceStore.getState().savedPropertyIds;
      const rentalIds = items.map((item) => item.id);
      const nonRentalIds = currentSaved.filter((id) => {
        const prop = usePropertyStore.getState().properties.find((p) => p.id === id);
        return prop ? prop.intent !== 'RENT' : false;
      });
      usePreferenceStore.setState({
        savedPropertyIds: Array.from(new Set([...rentalIds, ...nonRentalIds])),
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
      usePropertyStore.getState().properties.map((p) => [p.id, p]),
    );

    const items: SavedRentalItem[] = uniqueIds
      .map((id) => propertyMap.get(id))
      .filter((prop): prop is Property => Boolean(prop && prop.intent === 'RENT'))
      .map((prop) => ({
        ...prop,
        isAvailable: prop.listingStatus === 'PUBLISHED',
      }));

    return {
      success: true,
      data: {
        items,
        count: items.length,
      },
      source: 'MOCK',
    };
  },

  async saveRental(
    propertyId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ propertyId: string }>> {
    if (!useMock) {
      const res = await backendApiClient.post<{ propertyId: string }>(
        `/tenant/saved-rentals/${encodeURIComponent(propertyId)}`,
        undefined,
        { bypassMockGuard: true },
      );

      if (res.success) {
        addSavedRentalIdToStore(propertyId);
        return {
          success: true,
          statusCode: res.statusCode,
          message: res.message ?? 'Rental property saved',
          data: { propertyId },
          source: 'API',
        };
      }

      if (res.statusCode === 409) {
        addSavedRentalIdToStore(propertyId);
      }

      return {
        success: false,
        statusCode: res.statusCode,
        error: res.error ?? 'Failed to save rental property',
        errors: res.errors,
        source: 'API',
      };
    }

    const property = usePropertyStore
      .getState()
      .properties.find((p) => p.id === propertyId);

    if (!property) {
      return {
        success: false,
        statusCode: 404,
        error: 'Rental property not found.',
        source: 'MOCK',
      };
    }

    if (property.intent !== 'RENT' || property.listingStatus !== 'PUBLISHED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Only published, available rental properties can be saved.',
        source: 'MOCK',
      };
    }

    const added = addSavedRentalIdToStore(propertyId);
    if (!added) {
      return {
        success: false,
        statusCode: 409,
        error: 'Rental property is already saved.',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      statusCode: 201,
      message: 'Rental property saved to your list.',
      data: { propertyId },
      source: 'MOCK',
    };
  },

  async removeSavedRental(
    propertyId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ propertyId: string }>> {
    if (!useMock) {
      const res = await backendApiClient.delete<{ propertyId: string }>(
        `/tenant/saved-rentals/${encodeURIComponent(propertyId)}`,
        { bypassMockGuard: true },
      );

      if (res.success) {
        removeSavedRentalIdFromStore(propertyId);
        return {
          success: true,
          statusCode: res.statusCode,
          message: res.message ?? 'Rental property removed from saved list',
          data: { propertyId },
          source: 'API',
        };
      }

      return {
        success: false,
        statusCode: res.statusCode,
        error: res.error ?? 'Failed to remove saved rental',
        errors: res.errors,
        source: 'API',
      };
    }

    const removed = removeSavedRentalIdFromStore(propertyId);
    if (!removed) {
      return {
        success: false,
        statusCode: 404,
        error: 'Saved rental property not found.',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      statusCode: 200,
      message: 'Removed from saved rentals.',
      data: { propertyId },
      source: 'MOCK',
    };
  },
};
