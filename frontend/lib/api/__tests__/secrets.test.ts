import { apiClient } from '../apiClient';
import { listSecrets, putSecret, deleteSecret } from '../secrets';

jest.mock('../apiClient', () => ({
  apiClient: { get: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

const secret = {
  name: 'NPM_TOKEN',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  rotatedAt: '2026-12-01T00:00:00Z',
};

beforeEach(() => jest.clearAllMocks());

test('listSecrets requests /api/secrets', async () => {
  (apiClient.get as jest.Mock).mockResolvedValue({ data: [secret] });
  await expect(listSecrets()).resolves.toEqual([secret]);
  expect(apiClient.get).toHaveBeenCalledWith('/api/secrets');
});

test('putSecret sends { value } and maps 201 to created', async () => {
  (apiClient.put as jest.Mock).mockResolvedValue({ status: 201, data: secret });
  await expect(putSecret('NPM_TOKEN', 's3cret')).resolves.toEqual({
    secret,
    created: true,
  });
  expect(apiClient.put).toHaveBeenCalledWith('/api/secrets/NPM_TOKEN', {
    value: 's3cret',
  });
});

test('putSecret maps 200 to created: false', async () => {
  (apiClient.put as jest.Mock).mockResolvedValue({ status: 200, data: secret });
  await expect(putSecret('NPM_TOKEN', 's3cret')).resolves.toEqual({
    secret,
    created: false,
  });
});

test('deleteSecret accepts 204 and 404 and rejects 400', async () => {
  (apiClient.delete as jest.Mock).mockResolvedValue({ status: 204 });
  await expect(deleteSecret('NPM_TOKEN')).resolves.toBeUndefined();
  const [, config] = (apiClient.delete as jest.Mock).mock.calls[0];
  expect(config.validateStatus(204)).toBe(true);
  expect(config.validateStatus(404)).toBe(true);
  expect(config.validateStatus(400)).toBe(false);
  expect(apiClient.delete).toHaveBeenCalledWith(
    '/api/secrets/NPM_TOKEN',
    expect.anything(),
  );
});
