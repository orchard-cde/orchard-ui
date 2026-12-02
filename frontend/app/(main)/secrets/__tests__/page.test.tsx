import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SecretsPage from '../page';

jest.mock('@/lib/api/secrets', () => ({
  listSecrets: jest.fn(),
  putSecret: jest.fn(),
  deleteSecret: jest.fn(),
}));
import { listSecrets, putSecret, deleteSecret } from '@/lib/api/secrets';

const row = (name: string) => ({ name, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', rotatedAt: '2026-12-01T00:00:00Z' });

beforeEach(() => {
  jest.clearAllMocks();
  (listSecrets as jest.Mock).mockResolvedValue([row('npm_token'), row('NPM_TOKEN'), row('AWS_KEY')]);
  (putSecret as jest.Mock).mockResolvedValue({ secret: row('X'), created: true });
  (deleteSecret as jest.Mock).mockResolvedValue(undefined);
});

test('shows the spinner, then rows sorted by name', async () => {
  render(<SecretsPage />);
  expect(screen.getByRole('progressbar')).toBeInTheDocument();
  const rows = await screen.findAllByRole('row');
  const names = rows.slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent);
  expect(names).toEqual(['AWS_KEY', 'NPM_TOKEN', 'npm_token']);
});

test('initial load error hides the table', async () => {
  (listSecrets as jest.Mock).mockRejectedValue({ message: 'nope' });
  render(<SecretsPage />);
  expect(await screen.findByText('nope')).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
});

test('empty state', async () => {
  (listSecrets as jest.Mock).mockResolvedValue([]);
  render(<SecretsPage />);
  expect(await screen.findByText('No secrets yet. Add one to make it available to your groves.')).toBeInTheDocument();
});

test('Rotate opens the dialog with the name fixed', async () => {
  const user = userEvent.setup();
  render(<SecretsPage />);
  await user.click(await screen.findByRole('button', { name: 'Rotate AWS_KEY' }));
  expect(screen.getByRole('heading', { name: 'Rotate AWS_KEY' })).toBeInTheDocument();
  expect(screen.getByLabelText(/^Name/)).toBeDisabled();
});

test('Delete confirms, deletes and re-fetches', async () => {
  const user = userEvent.setup();
  render(<SecretsPage />);
  await user.click(await screen.findByRole('button', { name: 'Delete AWS_KEY' }));
  expect(screen.getByText('Delete AWS_KEY?')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(deleteSecret).toHaveBeenCalledWith('AWS_KEY'));
  await waitFor(() => expect(listSecrets).toHaveBeenCalledTimes(2));
  expect(await screen.findByText('AWS_KEY deleted')).toBeInTheDocument();
});

test('a save followed by a failed refresh keeps rows and offers Retry', async () => {
  const user = userEvent.setup();
  (listSecrets as jest.Mock)
    .mockResolvedValueOnce([row('AWS_KEY')])
    .mockRejectedValueOnce({ message: 'down' })
    .mockResolvedValueOnce([row('AWS_KEY'), row('NEW')]);
  render(<SecretsPage />);
  await user.click(await screen.findByRole('button', { name: 'Add secret' }));
  await user.type(screen.getByLabelText(/^Name/), 'NEW');
  await user.type(screen.getByLabelText(/^Value/), 'v');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('Saved, but the list could not be refreshed')).toBeInTheDocument();
  expect(screen.getByText('NEW saved')).toBeInTheDocument();
  expect(screen.getByText('AWS_KEY')).toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('NEW')).toBeInTheDocument();
  expect(screen.queryByText('Saved, but the list could not be refreshed')).toBeNull();
});

async function saveWhileInitialLoadPending() {
  const user = userEvent.setup();
  let resolveOlder!: (rows: ReturnType<typeof row>[]) => void;
  let rejectOlder!: (e: { message: string }) => void;
  let resolveNewer!: (rows: ReturnType<typeof row>[]) => void;
  (listSecrets as jest.Mock)
    .mockReturnValueOnce(new Promise((res, rej) => { resolveOlder = res; rejectOlder = rej; }))
    .mockReturnValueOnce(new Promise((res) => { resolveNewer = res; }));
  render(<SecretsPage />);
  await user.click(screen.getByRole('button', { name: 'Add secret' }));
  await user.type(screen.getByLabelText(/^Name/), 'B');
  await user.type(screen.getByLabelText(/^Value/), 'v');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(listSecrets).toHaveBeenCalledTimes(2));
  return { resolveOlder, rejectOlder, resolveNewer };
}

test('an older list response arriving after a newer one does not overwrite it', async () => {
  const { resolveOlder, resolveNewer } = await saveWhileInitialLoadPending();
  resolveNewer([row('A'), row('B')]);
  expect(await screen.findByText('B')).toBeInTheDocument();
  await act(async () => resolveOlder([row('A')]));
  expect(screen.getByText('A')).toBeInTheDocument();
  expect(screen.getByText('B')).toBeInTheDocument();
});

test('an older list failure arriving after a newer success shows no error', async () => {
  const { rejectOlder, resolveNewer } = await saveWhileInitialLoadPending();
  resolveNewer([row('A'), row('B')]);
  expect(await screen.findByText('B')).toBeInTheDocument();
  await act(async () => rejectOlder({ message: 'late failure' }));
  expect(screen.getByText('A')).toBeInTheDocument();
  expect(screen.queryByText('late failure')).toBeNull();
  expect(screen.queryByText('Saved, but the list could not be refreshed')).toBeNull();
});

test('Rotate saves a new value and announces it', async () => {
  const user = userEvent.setup();
  render(<SecretsPage />);
  await user.click(await screen.findByRole('button', { name: 'Rotate AWS_KEY' }));
  await user.type(screen.getByLabelText(/^Value/), 'fresh');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(putSecret).toHaveBeenCalledWith('AWS_KEY', 'fresh'));
  expect(await screen.findByText('AWS_KEY rotated')).toBeInTheDocument();
});

test('a failed delete shows the message and keeps the rows', async () => {
  const user = userEvent.setup();
  (deleteSecret as jest.Mock).mockRejectedValue({ message: 'nope' });
  render(<SecretsPage />);
  await user.click(await screen.findByRole('button', { name: 'Delete AWS_KEY' }));
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  expect(await screen.findByText('nope')).toBeInTheDocument();
  expect(screen.getByText('AWS_KEY')).toBeInTheDocument();
  expect(screen.getByText('NPM_TOKEN')).toBeInTheDocument();
});

test('a delete followed by a failed refresh says Deleted', async () => {
  const user = userEvent.setup();
  (listSecrets as jest.Mock)
    .mockResolvedValueOnce([row('AWS_KEY')])
    .mockRejectedValueOnce({ message: 'down' });
  render(<SecretsPage />);
  await user.click(await screen.findByRole('button', { name: 'Delete AWS_KEY' }));
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  expect(await screen.findByText('Deleted, but the list could not be refreshed')).toBeInTheDocument();
  expect(screen.queryByText('Saved, but the list could not be refreshed')).toBeNull();
});

test('the confirm dialog is locked while a delete is in flight', async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  let resolveDelete!: () => void;
  (deleteSecret as jest.Mock).mockReturnValue(new Promise<void>((res) => { resolveDelete = res; }));
  render(<SecretsPage />);
  await user.click(await screen.findByRole('button', { name: 'Delete AWS_KEY' }));
  const dialog = screen.getByRole('dialog');
  const confirm = within(dialog).getByRole('button', { name: 'Delete' });
  await user.click(confirm);
  expect(confirm).toBeDisabled();
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
  await user.click(confirm);
  expect(deleteSecret).toHaveBeenCalledTimes(1);
  await act(async () => resolveDelete());
  expect(await screen.findByText('AWS_KEY deleted')).toBeInTheDocument();
});
