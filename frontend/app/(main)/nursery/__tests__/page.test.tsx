import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NurseryPage from '../page';

jest.mock('@/lib/api/providers', () => ({
  listProviders: jest.fn(),
  createProvider: jest.fn(),
  updateProvider: jest.fn(),
}));
import { createProvider, listProviders, updateProvider } from '@/lib/api/providers';

const stamp = '2026-12-01T00:00:00Z';
const container = {
  id: 'c1',
  type: 'container',
  name: 'local',
  config: { workspaceRoot: null, engineUrl: null, machineTypeMapping: { '2': { memoryMb: '4096' } } },
  createdAt: stamp,
  updatedAt: stamp,
};
const ec2 = {
  id: 'e1',
  type: 'aws-ec2',
  name: 'aws-prod',
  config: {
    region: 'us-east-1',
    amiId: 'ami-1',
    keyPairName: 'k',
    securityGroupId: 'sg',
    subnetId: 'subnet',
    machineTypeMapping: null,
    ipMode: 'AUTO',
    sshKeyPath: null,
  },
  createdAt: stamp,
  updatedAt: stamp,
};

beforeEach(() => {
  jest.clearAllMocks();
  (listProviders as jest.Mock).mockResolvedValue([container, ec2]);
  (createProvider as jest.Mock).mockResolvedValue(container);
  (updateProvider as jest.Mock).mockResolvedValue(ec2);
});

test('shows the spinner, then providers sorted by name with type labels', async () => {
  render(<NurseryPage />);
  expect(screen.getByRole('progressbar')).toBeInTheDocument();
  const rows = await screen.findAllByRole('row');
  const cells = rows.slice(1).map((r) => within(r).getAllByRole('cell').map((c) => c.textContent));
  expect(cells[0].slice(0, 2)).toEqual(['aws-prod', 'AWS EC2']);
  expect(cells[1].slice(0, 2)).toEqual(['local', 'Container (local)']);
});

test('initial load error hides the table', async () => {
  (listProviders as jest.Mock).mockRejectedValue({ message: 'nope' });
  render(<NurseryPage />);
  expect(await screen.findByText('nope')).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
});

test('empty state', async () => {
  (listProviders as jest.Mock).mockResolvedValue([]);
  render(<NurseryPage />);
  expect(await screen.findByText(/No providers yet/)).toBeInTheDocument();
});

test('Edit opens the dialog prefilled with the stored values and the type locked', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit aws-prod' }));

  expect(screen.getByRole('heading', { name: 'Edit aws-prod' })).toBeInTheDocument();
  expect(screen.getByLabelText('Name')).toHaveValue('aws-prod');
  expect(screen.getByLabelText('Region')).toHaveValue('us-east-1');
  expect(screen.getByRole('combobox', { name: 'Type' })).toHaveAttribute('aria-disabled', 'true');
});

test('saving an edit sends a PUT with the full config and shows a notice', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit aws-prod' }));
  await user.clear(screen.getByLabelText('Region'));
  await user.type(screen.getByLabelText('Region'), 'eu-west-1');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(updateProvider).toHaveBeenCalledTimes(1));
  const [id, request] = (updateProvider as jest.Mock).mock.calls[0];
  expect(id).toBe('e1');
  expect(request.type).toBe('aws-ec2');
  expect(request.config.region).toBe('eu-west-1');
  expect(request.config.machineTypeMapping).toBeNull();
  expect(request.config.ipMode).toBe('AUTO');
  expect(await screen.findByText('aws-prod updated')).toBeInTheDocument();
});

test('a server error on save stays in the dialog', async () => {
  (updateProvider as jest.Mock).mockRejectedValue({ message: "'region': duplicate" });
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit aws-prod' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText("'region': duplicate")).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Edit aws-prod' })).toBeInTheDocument();
});

test('Add provider creates with the chosen type and defaults', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await screen.findAllByRole('row');
  await user.click(screen.getByRole('button', { name: 'Add provider' }));
  await user.type(screen.getByLabelText('Name'), 'local-qemu');
  await user.type(screen.getByLabelText('QEMU binary'), '/usr/bin/qemu');
  await user.type(screen.getByLabelText('qemu-img binary'), '/usr/bin/qemu-img');
  await user.type(screen.getByLabelText('Base image path'), '/img');
  await user.type(screen.getByLabelText('VM storage path'), '/vm');
  await user.type(screen.getByLabelText('Cloud-init template path'), '/ci');
  await user.type(screen.getByLabelText('SSH port range start'), '2222');
  await user.type(screen.getByLabelText('SSH port range end'), '2322');
  await user.type(screen.getByLabelText('VNC port range start'), '5900');
  await user.type(screen.getByLabelText('SSH public key'), 'ssh-ed25519 AAA');
  await user.type(screen.getByLabelText('Serial output'), 'file');
  await user.type(screen.getByLabelText('SSH private key path'), '/k');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(createProvider).toHaveBeenCalledTimes(1));
  const request = (createProvider as jest.Mock).mock.calls[0][0];
  expect(request.name).toBe('local-qemu');
  expect(request.type).toBe('qemu-local');
  expect(request.config.sshPortRangeStart).toBe('2222');
  expect(request.config.enableKvm).toBe('false');
  expect(request.config.machineTypeMapping).toBeNull();
});

test('a provider of an unknown type is listed with its raw type and cannot be edited', async () => {
  const unknown = { ...container, id: 'u1', type: 'unknown-type', name: 'mystery', config: {} };
  (listProviders as jest.Mock).mockResolvedValue([container, unknown]);
  render(<NurseryPage />);

  const row = (await screen.findByText('mystery')).closest('tr') as HTMLTableRowElement;
  expect(within(row).getByText('unknown-type')).toBeInTheDocument();
  expect(within(row).getByRole('button', { name: 'Edit mystery' })).toBeDisabled();
  expect(screen.getByRole('table')).toBeInTheDocument();
  // The page always shows an info banner; only an error alert would be a failure.
  for (const alert of screen.queryAllByRole('alert')) {
    expect(alert).not.toHaveClass('MuiAlert-colorError');
  }
});
