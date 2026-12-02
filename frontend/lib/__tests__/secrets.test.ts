import { validateSecretName, RESERVED_SECRET_NAMES } from '@/lib/secrets';

test.each(['NPM_TOKEN', '_x', 'a1', 'A'.repeat(255)])('accepts %s', (name) => {
  expect(validateSecretName(name)).toBeNull();
});

test.each(['', '1abc', 'NPM-TOKEN', 'NPM TOKEN', ' NPM_TOKEN', 'A'.repeat(256)])(
  'rejects %j',
  (name) => {
    expect(validateSecretName(name)).toBe(
      'Use letters, digits and underscores, starting with a letter or underscore (at most 255 characters).',
    );
  },
);

test.each([...RESERVED_SECRET_NAMES])('rejects reserved %s', (name) => {
  expect(validateSecretName(name)).toBe(
    `${name} is reserved and cannot be stored.`,
  );
});

test('reserved set is exactly the eight server names', () => {
  expect([...RESERVED_SECRET_NAMES].sort()).toEqual([
    'BASH_ENV',
    'ENV',
    'HOME',
    'IFS',
    'LD_LIBRARY_PATH',
    'LD_PRELOAD',
    'PATH',
    'SHELL',
  ]);
});
