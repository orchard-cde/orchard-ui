'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { Minus, Plus } from 'lucide-react';
import Button from '@/components/common/Button';
import { createProvider, updateProvider } from '@/lib/api/providers';
import { errorMessage } from '@/lib/errorMessage';
import { buildConfig, toFormValues, type FormValues } from '@/lib/providers/config';
import {
  PROVIDER_SCHEMAS,
  PROVIDER_TYPE_ORDER,
  hintFor,
  requiredKeys,
} from '@/lib/providers/schema';
import type { ProviderInstance, ProviderTypeId } from '@/types/orchard';

export interface ProviderDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: (name: string) => void;
  /** Present when editing; absent when adding. */
  existing?: ProviderInstance;
}

/** One explicit key-value pair. The key may be typed freely or picked from the type's known keys. */
interface Row {
  id: number;
  key: string;
  value: string;
}

/** Row errors keyed by row id. */
type RowErrors = Record<number, string>;

const NAME_MAX = 255;
const DEFAULT_TYPE = PROVIDER_TYPE_ORDER[0];

export default function ProviderDialog({ open, onClose, onSaved, existing }: ProviderDialogProps) {
  const nextId = useRef(0);
  const newRow = (key = '', value = ''): Row => ({ id: nextId.current++, key, value });

  const rowsFromValues = (values: FormValues): Row[] =>
    Object.entries(values).map(([key, value]) => newRow(key, value));

  const [name, setName] = useState('');
  const [type, setType] = useState<ProviderTypeId>(DEFAULT_TYPE);
  const [rows, setRows] = useState<Row[]>([]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<RowErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setName(existing.name);
      setType(existing.type);
      setRows(rowsFromValues(toFormValues(PROVIDER_SCHEMAS[existing.type], existing.config)));
    } else {
      setName('');
      setType(DEFAULT_TYPE);
      setRows([newRow()]);
    }
    setNameError(null);
    setRowErrors({});
    setFormError(null);
    setError(null);
  }, [open, existing?.id]);

  const schema = PROVIDER_SCHEMAS[type];
  const knownKeys = schema.fields.map((field) => field.key);
  const editing = existing !== undefined;

  const handleTypeChange = (next: ProviderTypeId) => {
    setType(next);
    setRows([newRow()]);
    setRowErrors({});
    setFormError(null);
  };

  const updateRow = (id: number, patch: Partial<Pick<Row, 'key' | 'value'>>) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    setRowErrors({});
  };

  const addRowAfter = (id: number) => {
    setRows((prev) => {
      const index = prev.findIndex((row) => row.id === id);
      const next = [...prev];
      next.splice(index + 1, 0, newRow());
      return next;
    });
  };

  const removeRow = (id: number) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((row) => row.id !== id) : prev));
    setRowErrors({});
  };

  const handleClose = () => {
    if (saving) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const trimmed = name.trim();
    const nameProblem = !trimmed
      ? 'Required.'
      : trimmed.length > NAME_MAX
        ? `Must be at most ${NAME_MAX} characters.`
        : null;
    setNameError(nameProblem);

    // Blank and duplicate keys are row errors; the rest goes through the schema check.
    const errors: RowErrors = {};
    const idByKey = new Map<string, number>();
    const values: FormValues = {};
    for (const row of rows) {
      const key = row.key.trim();
      if (key === '') {
        if (row.value.trim() !== '') errors[row.id] = 'Enter a key for this value.';
        continue;
      }
      if (idByKey.has(key)) {
        errors[row.id] = 'Duplicate key.';
        continue;
      }
      idByKey.set(key, row.id);
      values[key] = row.value;
    }

    const missing = requiredKeys(schema).filter((key) => !idByKey.has(key));
    setFormError(missing.length > 0 ? `Missing required keys: ${missing.join(', ')}.` : null);

    const built = buildConfig(schema, values);
    for (const [key, message] of Object.entries(built.errors)) {
      const id = idByKey.get(key);
      if (id !== undefined) errors[id] = message;
    }
    setRowErrors(errors);
    if (nameProblem || missing.length > 0 || built.config === null || Object.keys(errors).length > 0) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const request = { name: trimmed, type, config: built.config };
      if (existing) {
        await updateProvider(existing.id, request);
      } else {
        await createProvider(request);
      }
      onSaved(trimmed);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const renderRow = (row: Row) => {
    const field = schema.fields.find((f) => f.key === row.key.trim());
    const rowError = rowErrors[row.id];
    const helper = rowError ?? (field ? hintFor(field) : undefined);
    return (
      <Box key={row.id} display="flex" gap={1} alignItems="flex-start">
        <Autocomplete
          freeSolo
          options={knownKeys}
          inputValue={row.key}
          onInputChange={(_, next) => updateRow(row.id, { key: next })}
          disabled={saving}
          sx={{ width: 240, flexShrink: 0 }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Key"
              error={Boolean(rowError) && !row.key.trim()}
              helperText={field?.label}
            />
          )}
        />
        <TextField
          label="Value"
          value={row.value}
          onChange={(e) => updateRow(row.id, { value: e.target.value })}
          disabled={saving}
          error={Boolean(rowError)}
          helperText={helper}
          multiline={field?.kind === 'json'}
          minRows={field?.kind === 'json' ? 4 : undefined}
          fullWidth
          slotProps={field?.kind === 'json' ? { htmlInput: { style: { fontFamily: 'monospace' } } } : undefined}
        />
        <IconButton aria-label="Add row" onClick={() => addRowAfter(row.id)} disabled={saving} sx={{ mt: 1 }}>
          <Plus size={18} />
        </IconButton>
        <IconButton
          aria-label="Remove row"
          onClick={() => removeRow(row.id)}
          disabled={saving || rows.length === 1}
          sx={{ mt: 1 }}
        >
          <Minus size={18} />
        </IconButton>
      </Box>
    );
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      {open && (
        <>
          <DialogTitle>{existing ? `Edit ${existing.name}` : 'Add provider'}</DialogTitle>
          <Box component="form" onSubmit={handleSubmit} noValidate>
            <DialogContent>
              <Box display="flex" flexDirection="column" gap={3} sx={{ pt: 1 }}>
                {error && <Alert severity="error">{error}</Alert>}
                {formError && <Alert severity="error">{formError}</Alert>}
                <TextField
                  label="Name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameError(null);
                  }}
                  disabled={saving}
                  error={Boolean(nameError)}
                  helperText={nameError ?? undefined}
                  autoFocus={!editing}
                  fullWidth
                />
                <TextField
                  label="Type"
                  select
                  value={type}
                  onChange={(e) => handleTypeChange(e.target.value as ProviderTypeId)}
                  disabled={saving || editing}
                  helperText={
                    editing
                      ? "A provider's type can't be changed."
                      : `Required keys: ${requiredKeys(schema).join(', ')}.`
                  }
                  fullWidth
                >
                  {PROVIDER_TYPE_ORDER.map((option) => (
                    <MenuItem key={option} value={option}>
                      {PROVIDER_SCHEMAS[option].label}
                    </MenuItem>
                  ))}
                </TextField>
                <Box display="flex" flexDirection="column" gap={2}>
                  {rows.map(renderRow)}
                </Box>
              </Box>
            </DialogContent>
            <DialogActions>
              <Button variant="ghost" onClick={handleClose} disabled={saving}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </DialogActions>
          </Box>
        </>
      )}
    </Dialog>
  );
}
