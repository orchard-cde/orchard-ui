export function errorMessage(e: unknown, fallback = 'An unexpected error occurred'): string {
  return e && typeof e === 'object' && 'message' in e && typeof e.message === 'string'
    ? e.message
    : fallback;
}
