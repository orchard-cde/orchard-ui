import type { ProviderField, ProviderTypeSchema } from './schema';

// The server binds int fields as Java int; a larger value fails binding.
const JAVA_INT_MAX = 2147483647;

export type FormValues = Record<string, string>;
export type FieldErrors = Record<string, string>;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isIntKey = (key: string): boolean =>
  /^\d+$/.test(key) && Number(key) <= JAVA_INT_MAX;

// The server binds leaves as strings or null only (numbers and booleans are rejected),
// so a JSON map is valid when every leaf at any depth is a string or null.
const hasStringLeaves = (value: unknown): boolean => {
  if (value === null || typeof value === 'string') return true;
  if (!isPlainObject(value)) return false;
  return Object.values(value).every(hasStringLeaves);
};

function mapShapeError(
  shape: NonNullable<ProviderField['mapValue']>,
  entries: unknown[]
): string | null {
  if (shape === 'string') {
    return entries.every((entry) => typeof entry === 'string')
      ? null
      : 'Each CPU count needs a text value.';
  }
  const matches = (entry: unknown) =>
    isPlainObject(entry) &&
    Object.keys(entry).length === shape.keys.length &&
    shape.keys.every((key) => typeof entry[key] === 'string');
  return entries.every(matches) ? null : `Each entry needs exactly: ${shape.keys.join(', ')}.`;
}

/** Form values for a type's blank create form: booleans off, enums on their first option. */
export function defaultFormValues(schema: ProviderTypeSchema): FormValues {
  const values: FormValues = {};
  for (const field of schema.fields) {
    values[field.key] =
      field.kind === 'bool' ? 'false' : field.kind === 'enum' ? (field.options?.[0] ?? '') : '';
  }
  return values;
}

/** Form values for editing a stored instance. Stored leaves are strings, numbers, booleans or null. */
export function toFormValues(
  schema: ProviderTypeSchema,
  config: Record<string, unknown>
): FormValues {
  const values: FormValues = {};
  for (const field of schema.fields) {
    const raw = config[field.key];
    if (raw === null || raw === undefined) {
      values[field.key] = '';
    } else if (field.kind === 'json') {
      values[field.key] = JSON.stringify(raw, null, 2);
    } else {
      values[field.key] = String(raw);
    }
  }
  // Keys the schema does not know are kept as text, so they survive an edit.
  const known = new Set(schema.fields.map((field) => field.key));
  for (const [key, raw] of Object.entries(config)) {
    if (known.has(key)) continue;
    values[key] = raw === null || raw === undefined ? '' : typeof raw === 'string' ? raw : JSON.stringify(raw);
  }
  return values;
}

function convertField(
  field: ProviderField,
  raw: string
): { value: unknown } | { error: string } {
  switch (field.kind) {
    case 'text':
    case 'enum':
      return { value: raw };
    case 'int':
      if (!/^\d+$/.test(raw)) return { error: 'Enter a whole number.' };
      return Number(raw) <= JAVA_INT_MAX
        ? { value: raw }
        : { error: `Must be at most ${JAVA_INT_MAX}.` };
    case 'bool':
      return raw === 'true' || raw === 'false' ? { value: raw } : { error: 'Choose true or false.' };
    case 'json': {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return { error: 'Not valid JSON.' };
      }
      if (!isPlainObject(parsed)) return { error: 'Must be a JSON object.' };
      if (!hasStringLeaves(parsed)) return { error: 'Values must be strings.' };
      if (field.intKeys && !Object.keys(parsed).every(isIntKey)) {
        return { error: 'Keys must be whole numbers (CPU counts).' };
      }
      const shapeError = field.mapValue && mapShapeError(field.mapValue, Object.values(parsed));
      if (shapeError) return { error: shapeError };
      return { value: parsed };
    }
  }
}

/**
 * Turns form values into the config map the server binds. Returns errors keyed by field
 * key; `config` is null whenever there are errors. Every schema key is always present,
 * because the server rejects a config that omits a record component.
 */
export function buildConfig(
  schema: ProviderTypeSchema,
  values: FormValues
): { config: Record<string, unknown> | null; errors: FieldErrors } {
  const config: Record<string, unknown> = {};
  const errors: FieldErrors = {};

  const known = new Set(schema.fields.map((field) => field.key));
  for (const [key, value] of Object.entries(values)) {
    if (known.has(key)) continue;
    const text = value.trim();
    if (text !== '') config[key] = text;
  }

  for (const field of schema.fields) {
    // A key the user did not provide is left to the server's default, unless it is required.
    if (!(field.key in values)) {
      if (field.required) errors[field.key] = 'Required.';
      continue;
    }
    const raw = values[field.key].trim();
    if (raw === '') {
      if (field.blankAllowed) {
        config[field.key] = '';
      } else if (field.nullable && !field.required) {
        config[field.key] = null;
      } else {
        errors[field.key] = 'Required.';
      }
      continue;
    }
    const result = convertField(field, raw);
    if ('error' in result) {
      errors[field.key] = result.error;
    } else {
      config[field.key] = result.value;
    }
  }

  return Object.keys(errors).length === 0 ? { config, errors } : { config: null, errors };
}
