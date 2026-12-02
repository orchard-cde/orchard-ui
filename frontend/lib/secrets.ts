export const SECRET_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,254}$/;

export const RESERVED_SECRET_NAMES: ReadonlySet<string> = new Set([
  'BASH_ENV',
  'ENV',
  'HOME',
  'IFS',
  'LD_LIBRARY_PATH',
  'LD_PRELOAD',
  'PATH',
  'SHELL',
]);

export function validateSecretName(name: string): string | null {
  if (!SECRET_NAME_PATTERN.test(name)) {
    return 'Use letters, digits and underscores, starting with a letter or underscore (at most 255 characters).';
  }
  if (RESERVED_SECRET_NAMES.has(name)) {
    return `${name} is reserved and cannot be stored.`;
  }
  return null;
}
