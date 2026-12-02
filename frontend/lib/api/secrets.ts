import { apiClient } from './apiClient';
import type { SecretResponse } from '@/types/orchard';

export async function listSecrets(): Promise<SecretResponse[]> {
  const response = await apiClient.get<SecretResponse[]>('/api/secrets');
  return response.data;
}

export async function putSecret(
  name: string,
  value: string
): Promise<{ secret: SecretResponse; created: boolean }> {
  const response = await apiClient.put<SecretResponse>(
    `/api/secrets/${name}`,
    { value }
  );
  return { secret: response.data, created: response.status === 201 };
}

export async function deleteSecret(name: string): Promise<void> {
  await apiClient.delete(`/api/secrets/${name}`, {
    validateStatus: (status) => status === 204 || status === 404,
  });
}
