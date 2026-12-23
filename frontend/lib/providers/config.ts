import { MACHINE_TYPES_KEY } from './schema';

export type FormValues = Record<string, string>;
export type FieldErrors = Record<string, string>;

/**
 * Turns form values into the config map. A blank value is sent as null, and the server decides
 * whether null is valid for that key. The machine types value must parse as JSON; every other
 * value is sent as trimmed text. Returns `config: null` when there are errors.
 */
export function buildConfig(values: FormValues): {
  config: Record<string, unknown> | null;
  errors: FieldErrors;
} {
  const config: Record<string, unknown> = {};
  const errors: FieldErrors = {};
  for (const [key, value] of Object.entries(values)) {
    const text = value.trim();
    if (key === MACHINE_TYPES_KEY) {
      if (text === '') {
        config[key] = null;
        continue;
      }
      try {
        config[key] = JSON.parse(text);
      } catch {
        errors[key] = 'Not valid JSON.';
      }
      continue;
    }
    config[key] = text === '' ? null : text;
  }
  return Object.keys(errors).length === 0 ? { config, errors } : { config: null, errors };
}
