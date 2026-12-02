import { formatDate } from '@/lib/formatDate';

test('formats an ISO timestamp with toLocaleString', () => {
  const iso = '2026-12-01T10:30:00Z';
  expect(formatDate(iso)).toBe(new Date(iso).toLocaleString());
});

test('renders null as Never', () => {
  expect(formatDate(null)).toBe('Never');
});
