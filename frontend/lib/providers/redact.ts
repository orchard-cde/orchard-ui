const MASK = '••••••••';

/**
 * Display form of a sensitive value: the mask, then only the last four characters.
 * Values of eight characters or fewer show the mask alone, so nothing is revealed.
 */
export function redact(value: string): string {
  return value.length <= 8 ? MASK : `${MASK}${value.slice(-4)}`;
}
