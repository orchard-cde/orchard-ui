import { apiClient } from './apiClient';
import type { ProviderInstance, ProviderInstanceRequest } from '@/types/orchard';

export async function listProviders(): Promise<ProviderInstance[]> {
  const response = await apiClient.get<ProviderInstance[]>('/api/nursery/providers');
  return response.data;
}

export async function createProvider(
  request: ProviderInstanceRequest
): Promise<ProviderInstance> {
  const response = await apiClient.post<ProviderInstance>('/api/nursery/providers', request);
  return response.data;
}

export async function updateProvider(
  id: string,
  request: ProviderInstanceRequest
): Promise<ProviderInstance> {
  const response = await apiClient.put<ProviderInstance>(
    `/api/nursery/providers/${id}`,
    request
  );
  return response.data;
}
