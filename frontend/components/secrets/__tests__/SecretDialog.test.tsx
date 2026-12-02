import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SecretDialog from '../SecretDialog';

jest.mock('@/lib/api/secrets', () => ({ putSecret: jest.fn() }));
import { putSecret } from '@/lib/api/secrets';

const saved = { name: 'NPM_TOKEN', createdAt: 'x', updatedAt: 'x', rotatedAt: 'x' };

function renderDialog(props: Partial<React.ComponentProps<typeof SecretDialog>> = {}) {
  const onClose = jest.fn();
  const onSaved = jest.fn();
  const utils = render(
    <SecretDialog open onClose={onClose} onSaved={onSaved} existingNames={[]} {...props} />,
  );
  return { ...utils, onClose, onSaved };
}

beforeEach(() => {
  jest.clearAllMocks();
  (putSecret as jest.Mock).mockResolvedValue({ secret: saved, created: true });
});

test('add mode sends the typed name and value, then reports and closes', async () => {
  const user = userEvent.setup();
  const { onClose, onSaved } = renderDialog();
  await user.type(screen.getByLabelText(/^Name/), 'NPM_TOKEN');
  await user.type(screen.getByLabelText(/^Value/), 's3cret');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(putSecret).toHaveBeenCalledWith('NPM_TOKEN', 's3cret'));
  expect(onSaved).toHaveBeenCalledWith('NPM_TOKEN');
  expect(onClose).toHaveBeenCalled();
});

test('value field is a password input with no reveal control', () => {
  renderDialog();
  const value = screen.getByLabelText(/^Value/);
  expect(value).toHaveAttribute('type', 'password');
  expect(screen.queryByRole('button', { name: /show|reveal/i })).toBeNull();
});

test('rotate mode fixes the name and uses the rotate copy', () => {
  renderDialog({ existingName: 'NPM_TOKEN' });
  expect(screen.getByRole('heading', { name: 'Rotate NPM_TOKEN' })).toBeInTheDocument();
  expect(screen.getByLabelText(/^Name/)).toBeDisabled();
  expect(screen.getByLabelText(/^Name/)).toHaveValue('NPM_TOKEN');
  expect(screen.getByText("This replaces the stored value. Takes effect on the grove's next start.")).toBeInTheDocument();
});

test('invalid name shows the validation message and does not send', async () => {
  const user = userEvent.setup();
  renderDialog();
  await user.type(screen.getByLabelText(/^Name/), '1bad');
  await user.type(screen.getByLabelText(/^Value/), 'v');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(/Use letters, digits and underscores/)).toBeInTheDocument();
  expect(putSecret).not.toHaveBeenCalled();
});

test('existing name shows the overwrite helper and still saves', async () => {
  const user = userEvent.setup();
  renderDialog({ existingNames: ['NPM_TOKEN'] });
  await user.type(screen.getByLabelText(/^Name/), 'NPM_TOKEN');
  expect(screen.getByText('A secret with this name exists; saving replaces it.')).toBeInTheDocument();
  await user.type(screen.getByLabelText(/^Value/), 'v');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(putSecret).toHaveBeenCalledTimes(1));
});

test('does not warn for a name that differs only in case', async () => {
  const user = userEvent.setup();
  renderDialog({ existingNames: ['NPM_TOKEN'] });
  await user.type(screen.getByLabelText(/^Name/), 'npm_token');
  expect(screen.queryByText('A secret with this name exists; saving replaces it.')).toBeNull();
});

test('server error message is rendered verbatim and the fields stay', async () => {
  const user = userEvent.setup();
  (putSecret as jest.Mock).mockRejectedValue({ message: 'value must not exceed 65536 bytes' });
  const { onClose } = renderDialog();
  await user.type(screen.getByLabelText(/^Name/), 'NPM_TOKEN');
  await user.type(screen.getByLabelText(/^Value/), 'v');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('value must not exceed 65536 bytes')).toBeInTheDocument();
  expect(screen.getByLabelText(/^Name/)).toHaveValue('NPM_TOKEN');
  expect(onClose).not.toHaveBeenCalled();
});

test('while saving, Save and Cancel are disabled and neither Escape nor the backdrop closes', async () => {
  const user = userEvent.setup();
  let resolve!: (v: unknown) => void;
  (putSecret as jest.Mock).mockReturnValue(new Promise((r) => { resolve = r; }));
  const { onClose } = renderDialog();
  await user.type(screen.getByLabelText(/^Name/), 'NPM_TOKEN');
  await user.type(screen.getByLabelText(/^Value/), 'v');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  await user.keyboard('{Escape}');
  expect(onClose).not.toHaveBeenCalled();
  await user.click(document.querySelector('.MuiBackdrop-root')!);
  expect(onClose).not.toHaveBeenCalled();
  resolve({ secret: saved, created: true });
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

test('sends one request on a double click', async () => {
  const user = userEvent.setup();
  renderDialog();
  await user.type(screen.getByLabelText(/^Name/), 'NPM_TOKEN');
  await user.type(screen.getByLabelText(/^Value/), 'v');
  await user.dblClick(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(putSecret).toHaveBeenCalledTimes(1));
});

test('reopens empty after a failed save', async () => {
  const user = userEvent.setup();
  (putSecret as jest.Mock).mockRejectedValue({ message: 'boom' });
  const { rerender } = renderDialog();
  await user.type(screen.getByLabelText(/^Name/), 'NPM_TOKEN');
  await user.type(screen.getByLabelText(/^Value/), 'v');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await screen.findByText('boom');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  rerender(<SecretDialog open={false} onClose={jest.fn()} onSaved={jest.fn()} existingNames={[]} />);
  rerender(<SecretDialog open onClose={jest.fn()} onSaved={jest.fn()} existingNames={[]} />);
  expect(screen.getByLabelText(/^Name/)).toHaveValue('');
  expect(screen.getByLabelText(/^Value/)).toHaveValue('');
  expect(screen.queryByText('boom')).toBeNull();
});

test('reopens empty when the parent closes it without onClose', async () => {
  const user = userEvent.setup();
  const { rerender } = renderDialog();
  await user.type(screen.getByLabelText(/^Name/), 'NPM_TOKEN');
  await user.type(screen.getByLabelText(/^Value/), 'v');
  rerender(<SecretDialog open={false} onClose={jest.fn()} onSaved={jest.fn()} existingNames={[]} />);
  rerender(<SecretDialog open onClose={jest.fn()} onSaved={jest.fn()} existingNames={[]} />);
  expect(screen.getByLabelText(/^Name/)).toHaveValue('');
  expect(screen.getByLabelText(/^Value/)).toHaveValue('');
});

test('nothing in the DOM carries the value after a successful save', async () => {
  const user = userEvent.setup();
  const { container, onClose, rerender } = renderDialog();
  await user.type(screen.getByLabelText(/^Name/), 'NPM_TOKEN');
  await user.type(screen.getByLabelText(/^Value/), 'hunter2-unique');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  rerender(<SecretDialog open onClose={jest.fn()} onSaved={jest.fn()} existingNames={[]} />);
  expect(screen.getByLabelText(/^Value/)).toHaveValue('');
  expect(container.innerHTML).not.toContain('hunter2-unique');
  expect(document.body.innerHTML).not.toContain('hunter2-unique');
});

test('a rejected save renders the server message verbatim', async () => {
  const user = userEvent.setup();
  (putSecret as jest.Mock).mockRejectedValue({ message: 'reserved name: PATH' });
  renderDialog();
  await user.type(screen.getByLabelText(/^Name/), 'NPM_TOKEN');
  await user.type(screen.getByLabelText(/^Value/), 'v');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('reserved name: PATH')).toBeInTheDocument();
});
