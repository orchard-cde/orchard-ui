'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Button from '@/components/common/Button';
import { createProvider, updateProvider } from '@/lib/api/providers';
import { errorMessage } from '@/lib/errorMessage';
import {
  buildConfig,
  defaultFormValues,
  toFormValues,
  type FieldErrors,
  type FormValues,
} from '@/lib/providers/config';
import {
  PROVIDER_SCHEMAS,
  PROVIDER_TYPE_ORDER,
  type ProviderField,
} from '@/lib/providers/schema';
import type { ProviderInstance, ProviderTypeId } from '@/types/orchard';

export interface ProviderDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: (name: string) => void;
  /** Present when editing; absent when adding. */
  existing?: ProviderInstance;
}

const NAME_MAX = 255;
const DEFAULT_TYPE = PROVIDER_TYPE_ORDER[0];

export default function ProviderDialog({ open, onClose, onSaved, existing }: ProviderDialogProps) {
  const editing = existing !== undefined;
  const [name, setName] = useState('');
  const [type, setType] = useState<ProviderTypeId>(DEFAULT_TYPE);
  const [values, setValues] = useState<FormValues>({});
  const [nameError, setNameError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setName(existing.name);
      setType(existing.type);
      setValues(toFormValues(PROVIDER_SCHEMAS[existing.type], existing.config));
    } else {
      setName('');
      setType(DEFAULT_TYPE);
      setValues(defaultFormValues(PROVIDER_SCHEMAS[DEFAULT_TYPE]));
    }
    setNameError(null);
    setFieldErrors({});
    setError(null);
  }, [open, existing?.id]);

  const schema = PROVIDER_SCHEMAS[type];

  const handleTypeChange = (next: ProviderTypeId) => {
    setType(next);
    setValues(defaultFormValues(PROVIDER_SCHEMAS[next]));
    setFieldErrors({});
  };

  const setValue = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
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

    const built = buildConfig(schema, values);
    setFieldErrors(built.errors);
    if (nameProblem || built.config === null) return;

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

  const renderField = (field: ProviderField) => {
    const id = `provider-field-${field.key}`;
    const value = values[field.key] ?? '';
    const fieldError = fieldErrors[field.key];
    const helper = fieldError ?? field.helper;
    const common = {
      id,
      label: field.label,
      disabled: saving,
      error: Boolean(fieldError),
      helperText: helper,
      fullWidth: true,
      value,
    };

    switch (field.kind) {
      case 'text':
        return (
          <TextField
            key={field.key}
            {...common}
            onChange={(e) => setValue(field.key, e.target.value)}
            placeholder={field.nullable ? 'Optional' : undefined}
          />
        );
      case 'int':
        return (
          <TextField
            key={field.key}
            {...common}
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            onChange={(e) => setValue(field.key, e.target.value)}
          />
        );
      case 'enum':
        return (
          <TextField
            key={field.key}
            {...common}
            select
            onChange={(e) => setValue(field.key, e.target.value)}
          >
            {(field.options ?? []).map((option) => (
              <MenuItem key={option} value={option}>
                {option}
              </MenuItem>
            ))}
          </TextField>
        );
      case 'bool':
        return (
          <FormControlLabel
            key={field.key}
            label={field.label}
            control={
              <Switch
                id={id}
                checked={value === 'true'}
                disabled={saving}
                onChange={(e) => setValue(field.key, e.target.checked ? 'true' : 'false')}
              />
            }
          />
        );
      case 'json':
        return (
          <TextField
            key={field.key}
            {...common}
            multiline
            minRows={4}
            slotProps={{ htmlInput: { style: { fontFamily: 'monospace' } } }}
            onChange={(e) => setValue(field.key, e.target.value)}
          />
        );
    }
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
                <Box display="grid" gridTemplateColumns={{ xs: '1fr', sm: '1fr 1fr' }} gap={2}>
                  {schema.fields.map((field) =>
                    field.kind === 'json' ? (
                      <Box key={field.key} gridColumn={{ sm: '1 / -1' }}>
                        {renderField(field)}
                      </Box>
                    ) : (
                      renderField(field)
                    )
                  )}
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
