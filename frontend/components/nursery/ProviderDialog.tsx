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
import { buildConfig, type FormValues } from '@/lib/providers/config';
import { redact } from '@/lib/providers/redact';
import { MACHINE_TYPES_KEY, PROVIDER_SCHEMAS, PROVIDER_TYPE_ORDER } from '@/lib/providers/schema';
import type { ProviderInstance, ProviderTypeId } from '@/types/orchard';

export interface ProviderDialogProps {
  open: boolean;
  onClose: () => void;
  /** Called with the server's saved provider, before the dialog closes. */
  onSaved: (saved: ProviderInstance) => void;
  /** Present when editing; absent when adding. */
  existing?: ProviderInstance;
}

/** One explicit key-value pair. The key may be typed freely or picked from the type's known keys. */
interface Row {
  id: number;
  key: string;
  value: string;
  /** A stored sensitive value: shown redacted and sent unchanged unless replaced. */
  locked?: boolean;
  stored?: string;
  /** A stored non-string value (object, number, boolean) shown as JSON text; sent back as stored unless edited. */
  raw?: { value: unknown; text: string };
}

/** Row errors keyed by row id. */
type RowErrors = Record<number, string>;

const NAME_MAX = 255;
const DEFAULT_TYPE = PROVIDER_TYPE_ORDER[0];

/** A stored value as the text the form shows: strings as-is, null as blank, anything else as JSON. */
const valueText = (raw: unknown): string =>
  raw === null || raw === undefined ? '' : typeof raw === 'string' ? raw : JSON.stringify(raw);

const isSensitiveKey = (type: ProviderTypeId, key: string): boolean =>
  PROVIDER_SCHEMAS[type].sensitive.includes(key);

export default function ProviderDialog({ open, onClose, onSaved, existing }: ProviderDialogProps) {
  const nextId = useRef(0);
  const newRow = (key = '', value = ''): Row => ({ id: nextId.current++, key, value });

  const [name, setName] = useState('');
  const [type, setType] = useState<ProviderTypeId>(DEFAULT_TYPE);
  const [rows, setRows] = useState<Row[]>([]);
  const [machineText, setMachineText] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<RowErrors>({});
  const [machineError, setMachineError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const schema = PROVIDER_SCHEMAS[type];
  const editing = existing !== undefined;

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setName(existing.name);
      setType(existing.type);
      setRows(
        Object.entries(existing.config)
          .filter(([key]) => key !== MACHINE_TYPES_KEY)
          .map(([key, value]) => {
            if (!isSensitiveKey(existing.type, key)) {
              const text = valueText(value);
              const isText = typeof value === 'string' || value === null || value === undefined;
              return isText ? newRow(key, text) : { ...newRow(key, text), raw: { value, text } };
            }
            return { ...newRow(key, ''), locked: true, stored: valueText(value) };
          })
      );
      setMachineText(valueText(existing.config[MACHINE_TYPES_KEY]));
    } else {
      setName('');
      setType(DEFAULT_TYPE);
      setRows([newRow()]);
      setMachineText('');
    }
    setNameError(null);
    setRowErrors({});
    setMachineError(null);
    setError(null);
  }, [open, existing?.id]);

  const handleTypeChange = (next: ProviderTypeId) => {
    setType(next);
    setRows([newRow()]);
    setMachineText('');
    setRowErrors({});
    setMachineError(null);
  };

  const updateRow = (id: number, patch: Partial<Pick<Row, 'key' | 'value' | 'locked'>>) => {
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

    // Blank and duplicate keys are row errors. The machine types field is not a row: its key is reserved.
    const errors: RowErrors = {};
    const idByKey = new Map<string, number>();
    const values: FormValues = {};
    for (const row of rows) {
      const key = row.key.trim();
      if (key === '') {
        if (row.value.trim() !== '') errors[row.id] = 'Enter a key for this value.';
        continue;
      }
      if (key === MACHINE_TYPES_KEY) {
        errors[row.id] = schema.machineTypes
          ? 'Use the Machine types field for this.'
          : 'This provider type has no machine types.';
        continue;
      }
      if (idByKey.has(key)) {
        errors[row.id] = 'Duplicate key.';
        continue;
      }
      idByKey.set(key, row.id);
      // A locked sensitive row sends its stored value, which the form never displayed in full.
      values[key] = row.locked && isSensitiveKey(type, key) ? (row.stored ?? '') : row.value;
    }
    if (schema.machineTypes) values[MACHINE_TYPES_KEY] = machineText;

    const built = buildConfig(values);
    const machineProblem = built.errors[MACHINE_TYPES_KEY] ?? null;
    setRowErrors(errors);
    setMachineError(machineProblem);
    if (nameProblem || built.config === null || Object.keys(errors).length > 0) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      // A stored non-string value the user did not edit goes back exactly as stored.
      const config = built.config;
      for (const row of rows) {
        const key = row.key.trim();
        if (row.raw && key !== '' && row.value === row.raw.text) config[key] = row.raw.value;
      }
      const request = { name: trimmed, type, config };
      const saved = existing
        ? await updateProvider(existing.id, request)
        : await createProvider(request);
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const renderRow = (row: Row) => {
    const sensitive = isSensitiveKey(type, row.key.trim());
    const rowError = rowErrors[row.id];
    const locked = Boolean(row.locked) && sensitive;
    return (
      <Box key={row.id} display="flex" gap={1} alignItems="flex-start">
        <Autocomplete
          freeSolo
          options={schema.keys}
          inputValue={row.key}
          onInputChange={(_, next) => updateRow(row.id, { key: next })}
          disabled={saving}
          sx={{ width: 240, flexShrink: 0 }}
          renderInput={(params) => <TextField {...params} label="Key" />}
        />
        <TextField
          label="Value"
          value={locked ? redact(row.stored ?? '') : row.value}
          onChange={(e) => updateRow(row.id, { value: e.target.value })}
          disabled={saving || locked}
          type={sensitive && !locked ? 'password' : 'text'}
          autoComplete="off"
          error={Boolean(rowError)}
          helperText={rowError}
          fullWidth
        />
        {locked && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => updateRow(row.id, { locked: false, value: '' })}
            disabled={saving}
            sx={{ mt: 1 }}
          >
            Replace
          </Button>
        )}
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
                  helperText={editing ? "A provider's type can't be changed." : undefined}
                  fullWidth
                >
                  {PROVIDER_TYPE_ORDER.map((option) => (
                    <MenuItem key={option} value={option}>
                      {PROVIDER_SCHEMAS[option].label}
                    </MenuItem>
                  ))}
                </TextField>
                {schema.machineTypes && (
                  <TextField
                    label="Machine types"
                    value={machineText}
                    onChange={(e) => {
                      setMachineText(e.target.value);
                      setMachineError(null);
                    }}
                    disabled={saving}
                    error={Boolean(machineError)}
                    helperText={machineError ?? undefined}
                    multiline
                    minRows={4}
                    fullWidth
                    slotProps={{ htmlInput: { style: { fontFamily: 'monospace' } } }}
                  />
                )}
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
