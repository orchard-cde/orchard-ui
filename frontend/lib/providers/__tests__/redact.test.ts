import { redact } from '../redact';

test('a long sensitive value shows the mask and only its last four characters', () => {
  expect(redact('AKIAEXAMPLE1234')).toBe('••••••••1234');
});

test('a short sensitive value shows only the mask', () => {
  expect(redact('short')).toBe('••••••••');
  expect(redact('12345678')).toBe('••••••••');
});
