import { buildConfig, defaultFormValues, toFormValues } from '../config';
import { PROVIDER_SCHEMAS } from '../schema';

const container = PROVIDER_SCHEMAS.container;
const qemu = PROVIDER_SCHEMAS['qemu-local'];

const filled = (schema: typeof qemu, overrides: Record<string, string> = {}) => {
  const values = defaultFormValues(schema);
  for (const field of schema.fields) {
    if (field.kind === 'text') values[field.key] = 'x';
    if (field.kind === 'int') values[field.key] = '1';
    if (field.kind === 'json') values[field.key] = '{}';
  }
  return { ...values, ...overrides };
};

const containerValues = {
  defaultImage: 'mcr.microsoft.com/devcontainers/base:ubuntu',
  workspaceRoot: '',
  engineUrl: '',
  machineTypeMapping: '{"2": {"memoryMb": "4096"}}',
};

test('blank nullable fields are sent as null', () => {
  const { config, errors } = buildConfig(container, containerValues);
  expect(errors).toEqual({});
  expect(config).toEqual({
    defaultImage: 'mcr.microsoft.com/devcontainers/base:ubuntu',
    workspaceRoot: null,
    engineUrl: null,
    machineTypeMapping: { 2: { memoryMb: '4096' } },
  });
});

test('blank required field is an error and yields no config', () => {
  const { config, errors } = buildConfig(qemu, { ...defaultFormValues(qemu) });
  expect(config).toBeNull();
  expect(errors.qemuBinary).toBe('Required.');
  expect(errors.sshPortRangeStart).toBe('Required.');
});

test('int fields must be whole numbers and are sent as strings', () => {
  const values = filled(qemu);
  const { errors } = buildConfig(qemu, { ...values, sshPortRangeStart: '2.5' });
  expect(errors.sshPortRangeStart).toBe('Enter a whole number.');

  const tooBig = buildConfig(qemu, { ...values, sshPortRangeStart: '2147483648' });
  expect(tooBig.errors.sshPortRangeStart).toBe('Must be at most 2147483647.');
  expect(tooBig.config).toBeNull();

  const max = buildConfig(qemu, { ...values, sshPortRangeStart: '2147483647' });
  expect(max.errors.sshPortRangeStart).toBeUndefined();

  const ok = buildConfig(qemu, { ...values, sshPortRangeStart: ' 2222 ' });
  expect(ok.errors.sshPortRangeStart).toBeUndefined();
  expect(ok.config?.sshPortRangeStart).toBe('2222');
});

test('bool fields are sent as the strings true and false', () => {
  const { config } = buildConfig(qemu, filled(qemu, { enableKvm: 'true' }));
  expect(config?.enableKvm).toBe('true');
  expect(config?.autoProvision).toBe('false');
});

test('json map must be an object with string leaves', () => {
  const base = { ...containerValues, workspaceRoot: '/x', engineUrl: 'unix:///s' };

  expect(buildConfig(container, { ...base, machineTypeMapping: '[]' }).errors.machineTypeMapping).toBe(
    'Must be a JSON object.'
  );
  expect(buildConfig(container, { ...base, machineTypeMapping: '{' }).errors.machineTypeMapping).toBe(
    'Not valid JSON.'
  );
  expect(
    buildConfig(container, { ...base, machineTypeMapping: '{"2": {"memoryMb": 4096}}' }).errors
      .machineTypeMapping
  ).toBe('Values must be strings.');

  expect(
    buildConfig(container, { ...base, machineTypeMapping: '{"two": {"memoryMb": "4096"}}' }).errors
      .machineTypeMapping
  ).toBe('Keys must be whole numbers (CPU counts).');
  expect(
    buildConfig(container, { ...base, machineTypeMapping: '{"2x": {"memoryMb": "4096"}}' }).errors
      .machineTypeMapping
  ).toBe('Keys must be whole numbers (CPU counts).');
  expect(
    buildConfig(container, { ...base, machineTypeMapping: '{"2147483648": {"memoryMb": "4096"}}' })
      .errors.machineTypeMapping
  ).toBe('Keys must be whole numbers (CPU counts).');

  const ok = buildConfig(container, { ...base, machineTypeMapping: '{"2": {"memoryMb": "4096"}}' });
  expect(ok.config?.machineTypeMapping).toEqual({ 2: { memoryMb: '4096' } });
});

test('toFormValues round-trips a stored config', () => {
  const stored = {
    defaultImage: 'mcr.microsoft.com/devcontainers/base:ubuntu',
    workspaceRoot: null,
    engineUrl: 'tcp://h:2375',
    machineTypeMapping: { '2': { memoryMb: '4096' } },
  };
  const values = toFormValues(container, stored);
  expect(values.workspaceRoot).toBe('');
  expect(values.engineUrl).toBe('tcp://h:2375');
  expect(JSON.parse(values.machineTypeMapping)).toEqual({ '2': { memoryMb: '4096' } });

  const rebuilt = buildConfig(container, values);
  expect(rebuilt.errors).toEqual({});
  expect(rebuilt.config).toEqual({ ...stored });
});

test('toFormValues turns stored numbers and booleans into form strings', () => {
  const values = toFormValues(qemu, { sshPortRangeStart: 2222, enableKvm: true });
  expect(values.sshPortRangeStart).toBe('2222');
  expect(values.enableKvm).toBe('true');
});

test('every schema key is present in a valid config', () => {
  for (const schema of Object.values(PROVIDER_SCHEMAS)) {
    const { config } = buildConfig(schema, filled(schema));
    expect(config && Object.keys(config).sort()).toEqual(schema.fields.map((f) => f.key).sort());
  }
});

test('a blank blankAllowed field is sent as an empty string', () => {
  const { config, errors } = buildConfig(qemu, filled(qemu, { sshPublicKey: '' }));
  expect(errors).toEqual({});
  expect(config?.sshPublicKey).toBe('');

  const blankBinary = buildConfig(qemu, filled(qemu, { qemuBinary: '' }));
  expect(blankBinary.errors.qemuBinary).toBe('Required.');
});

test('machineTypeMapping values must have the shape the type binds', () => {
  const mappingError = (schema: typeof qemu, machineTypeMapping: string) =>
    buildConfig(schema, filled(schema, { machineTypeMapping })).errors.machineTypeMapping;

  expect(mappingError(container, '{"2": "x"}')).toBe('Each entry needs exactly: memoryMb.');

  const qemuShape = 'Each entry needs exactly: memoryMb, diskGb.';
  expect(mappingError(qemu, '{"2": {"memoryMb": "4096"}}')).toBe(qemuShape);
  expect(mappingError(qemu, '{"2": {"memoryMb": "4096", "diskGb": "40", "extra": "1"}}')).toBe(
    qemuShape
  );
  expect(mappingError(qemu, '{"2": {"memoryMb": "4096", "diskGb": null}}')).toBe(qemuShape);
  expect(mappingError(qemu, '{"2": {"memoryMb": "4096", "diskGb": "40"}}')).toBeUndefined();

  const ec2 = PROVIDER_SCHEMAS['aws-ec2'];
  expect(mappingError(ec2, '{"2": "t3.small"}')).toBeUndefined();
  expect(mappingError(ec2, '{"2": {"a": "b"}}')).toBe('Each CPU count needs a text value.');
});

test('user-defined keys are sent as text and blank ones are dropped', () => {
  const values = { ...filled(container), extraSetting: ' on ', emptyOne: '   ' };
  const { config, errors } = buildConfig(container, { ...values, workspaceRoot: '', engineUrl: '', machineTypeMapping: '{"2": {"memoryMb": "4096"}}' });
  expect(errors).toEqual({});
  expect(config?.extraSetting).toBe('on');
  expect(config).not.toHaveProperty('emptyOne');
});

test('unknown keys on a stored config survive toFormValues', () => {
  const values = toFormValues(container, { workspaceRoot: null, engineUrl: null, machineTypeMapping: null, legacyFlag: 'yes', count: 3 });
  expect(values.legacyFlag).toBe('yes');
  expect(values.count).toBe('3');
});
