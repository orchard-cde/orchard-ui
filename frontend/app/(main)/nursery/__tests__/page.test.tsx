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
    accountId: '123456789012',
    amiId: 'ami-1',
    keyPairName: 'k',
    securityGroupId: 'sg',
    subnetId: 'subnet',
    machineTypeMapping: { '2': 't3.medium' },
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

/** The value input on the row whose key input currently reads `key`. */
const valueOf = (key: string) => {
  const keys = screen.getAllByLabelText('Key') as HTMLInputElement[];
  const index = keys.findIndex((input) => input.value === key);
  if (index < 0) throw new Error(`no row with key ${key}`);
  return screen.getAllByLabelText('Value')[index];
};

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

test('Edit opens the dialog with each stored key as its own row and the type locked', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit aws-prod' }));

  expect(screen.getByRole('heading', { name: 'Edit aws-prod' })).toBeInTheDocument();
  expect(screen.getByLabelText('Name')).toHaveValue('aws-prod');
  expect(valueOf('region')).toHaveValue('us-east-1');
  expect(valueOf('ipMode')).toHaveValue('AUTO');
  expect(screen.getByRole('combobox', { name: 'Type' })).toHaveAttribute('aria-disabled', 'true');
});

test('saving an edit sends a PUT with the full config and shows a notice', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit aws-prod' }));
  await user.clear(valueOf('region'));
  await user.type(valueOf('region'), 'eu-west-1');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(updateProvider).toHaveBeenCalledTimes(1));
  const [id, request] = (updateProvider as jest.Mock).mock.calls[0];
  expect(id).toBe('e1');
  expect(request.type).toBe('aws-ec2');
  expect(request.config.region).toBe('eu-west-1');
  expect(request.config.machineTypeMapping).toEqual({ '2': 't3.medium' });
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

test('Add provider starts with one empty row and a standalone Machine types field', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await screen.findAllByRole('row');
  await user.click(screen.getByRole('button', { name: 'Add provider' }));

  expect(screen.getAllByLabelText('Key')).toHaveLength(1);
  expect(screen.getAllByLabelText('Value')).toHaveLength(1);
  expect(screen.getByLabelText('Machine types')).toBeInTheDocument();
});

test('Add provider creates from explicit key and value rows, added with +', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await screen.findAllByRole('row');
  await user.click(screen.getByRole('button', { name: 'Add provider' }));

  const pairs: [string, string][] = [
    ['name', 'local-qemu'],
    ['qemuBinary', '/usr/bin/qemu'],
    ['qemuImgBinary', '/usr/bin/qemu-img'],
    ['baseImagePath', '/img'],
    ['vmStoragePath', '/vm'],
    ['cloudInitTemplatePath', '/ci'],
    ['sshPortRangeStart', '2222'],
    ['sshPortRangeEnd', '2322'],
    ['vncPortRangeStart', '5900'],
    ['sshPublicKey', 'ssh-ed25519 AAA'],
    ['serialOutput', 'file'],
    ['sshKeyPath', '/k'],
    ['enableKvm', 'false'],
    ['autoProvision', 'true'],
  ];
  for (const [key, value] of pairs) {
    if (key === 'name') {
      await user.type(screen.getByLabelText('Name'), value);
      continue;
    }
    const keys = screen.getAllByLabelText('Key');
    const values = screen.getAllByLabelText('Value');
    await user.type(keys[keys.length - 1], key);
    await user.type(values[values.length - 1], value);
    await user.click(screen.getAllByRole('button', { name: 'Add row' }).at(-1)!);
  }
  await user.type(screen.getByLabelText('Machine types'), '{{"2": {{"memoryMb": "4096", "diskGb": "40"}}');
  // The last row added is empty; remove it so it does not count as a key.
  await user.click(screen.getAllByRole('button', { name: 'Remove row' }).at(-1)!);
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(createProvider).toHaveBeenCalledTimes(1));
  const request = (createProvider as jest.Mock).mock.calls[0][0];
  expect(request.name).toBe('local-qemu');
  expect(request.type).toBe('qemu-local');
  expect(request.config.sshPortRangeStart).toBe('2222');
  expect(request.config.enableKvm).toBe('false');
  expect(request.config.machineTypeMapping).toEqual({ '2': { memoryMb: '4096', diskGb: '40' } });
}, 30000);

test('machine types are sent as the parsed mapping, and the reserved key is refused', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await screen.findAllByRole('row');
  await user.click(screen.getByRole('button', { name: 'Add provider' }));
  await user.type(screen.getByLabelText('Name'), 'small');
  await user.type(
    screen.getByLabelText('Machine types'),
    '{{"2": {{"memoryMb": "4096", "diskGb": "40"}}'
  );
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(createProvider).toHaveBeenCalledTimes(1));
  const request = (createProvider as jest.Mock).mock.calls[0][0];
  expect(request.config.machineTypeMapping).toEqual({ '2': { memoryMb: '4096', diskGb: '40' } });
  expect(Object.keys(request.config)).toEqual(['machineTypeMapping']);
}, 30000);

test('a row keyed machineTypeMapping is refused in favour of the Machine types field', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await screen.findAllByRole('row');
  await user.click(screen.getByRole('button', { name: 'Add provider' }));
  await user.type(screen.getByLabelText('Name'), 'dup');
  await user.type(screen.getByLabelText('Key'), 'machineTypeMapping');
  await user.type(screen.getByLabelText('Value'), '{{}');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByText('Use the Machine types field for this.')).toBeInTheDocument();
  expect(createProvider).not.toHaveBeenCalled();
});

test('a duplicate key is a row error and nothing is sent', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit aws-prod' }));
  await user.click(screen.getAllByRole('button', { name: 'Add row' }).at(-1)!);
  const keys = screen.getAllByLabelText('Key');
  await user.type(keys[keys.length - 1], 'region');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByText('Duplicate key.')).toBeInTheDocument();
  expect(updateProvider).not.toHaveBeenCalled();
});

test('a sensitive value is shown redacted and sent unchanged unless replaced', async () => {
  const secret = {
    ...ec2,
    id: 's1',
    name: 'secret-aws',
    config: { ...ec2.config, secretAccessKey: 'AKIAEXAMPLE1234' },
  };
  (listProviders as jest.Mock).mockResolvedValue([secret]);
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit secret-aws' }));

  expect(screen.getByDisplayValue('••••••••1234')).toBeInTheDocument();
  expect(screen.queryByDisplayValue('AKIAEXAMPLE1234')).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(updateProvider).toHaveBeenCalledTimes(1));
  expect((updateProvider as jest.Mock).mock.calls[0][1].config.secretAccessKey).toBe('AKIAEXAMPLE1234');
});

test('Replace clears a redacted value and the typed value is sent', async () => {
  const secret = {
    ...ec2,
    id: 's1',
    name: 'secret-aws',
    config: { ...ec2.config, secretAccessKey: 'AKIAEXAMPLE1234' },
  };
  (listProviders as jest.Mock).mockResolvedValue([secret]);
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit secret-aws' }));

  await user.click(screen.getByRole('button', { name: 'Replace' }));
  await user.type(valueOf('secretAccessKey'), 'NEWSECRET9999');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(updateProvider).toHaveBeenCalledTimes(1));
  expect((updateProvider as jest.Mock).mock.calls[0][1].config.secretAccessKey).toBe('NEWSECRET9999');
});

test('a key with a blank value is sent as null', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await screen.findAllByRole('row');
  await user.click(screen.getByRole('button', { name: 'Add provider' }));
  await user.type(screen.getByLabelText('Name'), 'blank');
  await user.type(screen.getByLabelText('Key'), 'amiId');
  await user.type(screen.getByLabelText('Machine types'), '{{}');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(createProvider).toHaveBeenCalledTimes(1));
  expect((createProvider as jest.Mock).mock.calls[0][0].config).toEqual({ amiId: null, machineTypeMapping: {} });
});

test('invalid machine types JSON blocks save and is shown on the field', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await screen.findAllByRole('row');
  await user.click(screen.getByRole('button', { name: 'Add provider' }));
  await user.type(screen.getByLabelText('Name'), 'bad');
  await user.type(screen.getByLabelText('Machine types'), '{{nope');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByText('Not valid JSON.')).toBeInTheDocument();
  expect(createProvider).not.toHaveBeenCalled();
});

test('a second edit after a save sends the saved secret even when the refresh fails', async () => {
  const secret = { ...ec2, config: { ...ec2.config, secretAccessKey: 'OLDSECRET1234' } };
  (listProviders as jest.Mock)
    .mockResolvedValueOnce([secret])
    .mockRejectedValue({ message: 'offline' });
  (updateProvider as jest.Mock).mockImplementation(async (_id, req) => ({ ...secret, config: req.config }));
  const user = userEvent.setup();
  render(<NurseryPage />);

  await user.click(await screen.findByRole('button', { name: 'Edit aws-prod' }));
  await user.click(screen.getByRole('button', { name: 'Replace' }));
  await user.type(screen.getByLabelText('Value', { selector: 'input[type="password"]' }), 'NEWSECRET9999');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(updateProvider).toHaveBeenCalledTimes(1));

  await user.click(await screen.findByRole('button', { name: 'Edit aws-prod' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(updateProvider).toHaveBeenCalledTimes(2));
  expect((updateProvider as jest.Mock).mock.calls[1][1].config.secretAccessKey).toBe('NEWSECRET9999');
}, 30000);

test('an untouched nested value under an unknown key is sent back as stored', async () => {
  const withTags = { ...container, config: { ...container.config, tags: { a: 'b' } } };
  (listProviders as jest.Mock).mockResolvedValue([withTags]);
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit local' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(updateProvider).toHaveBeenCalledTimes(1));
  expect((updateProvider as jest.Mock).mock.calls[0][1].config.tags).toEqual({ a: 'b' });
});

test('an edited nested value under an unknown key is sent as the typed text', async () => {
  const withTags = { ...container, config: { ...container.config, tags: { a: 'b' } } };
  (listProviders as jest.Mock).mockResolvedValue([withTags]);
  const user = userEvent.setup();
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit local' }));
  await user.clear(valueOf('tags'));
  await user.type(valueOf('tags'), 'plain');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(updateProvider).toHaveBeenCalledTimes(1));
  expect((updateProvider as jest.Mock).mock.calls[0][1].config.tags).toBe('plain');
});

test('adding a Kubernetes provider offers no machine types and sends none', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await screen.findAllByRole('row');
  await user.click(screen.getByRole('button', { name: 'Add provider' }));
  await user.click(screen.getByRole('combobox', { name: 'Type' }));
  await user.click(screen.getByRole('option', { name: 'Kubernetes' }));
  expect(screen.queryByLabelText('Machine types')).not.toBeInTheDocument();

  await user.type(screen.getByLabelText('Name'), 'cluster');
  await user.type(screen.getByLabelText('Key'), 'namespace');
  await user.type(screen.getByLabelText('Value'), 'orchard-groves');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(createProvider).toHaveBeenCalledTimes(1));
  expect((createProvider as jest.Mock).mock.calls[0][0]).toEqual({
    name: 'cluster',
    type: 'kubernetes',
    config: { namespace: 'orchard-groves' },
  });
}, 30000);

test('editing a Kubernetes provider sends its stored keys and no machine types', async () => {
  const user = userEvent.setup();
  const cluster = {
    id: 'k1',
    type: 'kubernetes',
    name: 'cluster',
    config: { namespace: 'orchard-groves', storageClass: null, readyTimeoutSeconds: '300' },
    createdAt: stamp,
    updatedAt: stamp,
  };
  (listProviders as jest.Mock).mockResolvedValue([cluster]);
  (updateProvider as jest.Mock).mockResolvedValue(cluster);
  render(<NurseryPage />);
  await user.click(await screen.findByRole('button', { name: 'Edit cluster' }));
  expect(screen.queryByLabelText('Machine types')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(updateProvider).toHaveBeenCalledTimes(1));
  expect((updateProvider as jest.Mock).mock.calls[0][1].config).toStrictEqual({
    namespace: 'orchard-groves',
    storageClass: null,
    readyTimeoutSeconds: '300',
  });
}, 30000);

test('a machineTypeMapping row on a Kubernetes provider is refused without naming a hidden field', async () => {
  const user = userEvent.setup();
  render(<NurseryPage />);
  await screen.findAllByRole('row');
  await user.click(screen.getByRole('button', { name: 'Add provider' }));
  await user.click(screen.getByRole('combobox', { name: 'Type' }));
  await user.click(screen.getByRole('option', { name: 'Kubernetes' }));
  await user.type(screen.getByLabelText('Name'), 'cluster');
  await user.type(screen.getByLabelText('Key'), 'machineTypeMapping');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByText('This provider type has no machine types.')).toBeInTheDocument();
  expect(createProvider).not.toHaveBeenCalled();
}, 30000);
