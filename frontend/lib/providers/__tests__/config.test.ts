import { buildConfig } from '../config';
import { PROVIDER_SCHEMAS } from '../schema';

test('every key is sent as trimmed text, and blank is null', () => {
  const { config, errors } = buildConfig({ region: ' us-east-1 ', amiId: '', machineTypeMapping: '{"2": "t3.small"}' });
  expect(errors).toEqual({});
  expect(config).toEqual({ region: 'us-east-1', amiId: null, machineTypeMapping: { '2': 't3.small' } });
});

test('blank machine types is sent as null, and the server decides', () => {
  const { config, errors } = buildConfig({ machineTypeMapping: '  ' });
  expect(errors).toEqual({});
  expect(config).toEqual({ machineTypeMapping: null });
});

test('machine types that are not JSON are an error and nothing is sent', () => {
  const { config, errors } = buildConfig({ region: 'x', machineTypeMapping: '{nope' });
  expect(config).toBeNull();
  expect(errors).toEqual({ machineTypeMapping: 'Not valid JSON.' });
});

test('keys are not validated against the schema: unknown keys pass through', () => {
  const { config } = buildConfig({ someFutureKey: 'v', machineTypeMapping: '{}' });
  expect(config).toEqual({ someFutureKey: 'v', machineTypeMapping: {} });
});

test('sensitive keys are a subset of the type key names', () => {
  for (const schema of Object.values(PROVIDER_SCHEMAS)) {
    for (const key of schema.sensitive) expect(schema.keys).toContain(key);
  }
  expect(PROVIDER_SCHEMAS['aws-ec2'].sensitive).toEqual(['secretAccessKey']);
});
