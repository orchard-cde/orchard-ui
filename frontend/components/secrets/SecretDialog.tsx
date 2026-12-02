'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Button from '@/components/common/Button';
import { putSecret } from '@/lib/api/secrets';
import { validateSecretName } from '@/lib/secrets';

export interface SecretDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: (name: string) => void;
  existingNames: readonly string[];
  existingName?: string;
}

const ADD_COPY =
  "Saving a name that already exists replaces its value. Takes effect on the grove's next start.";
const ROTATE_COPY = "This replaces the stored value. Takes effect on the grove's next start.";
const OVERWRITE_HELPER = 'A secret with this name exists; saving replaces it.';

export default function SecretDialog({
  open,
  onClose,
  onSaved,
  existingNames,
  existingName,
}: SecretDialogProps) {
  const rotating = existingName !== undefined;
  const [typedName, setTypedName] = useState('');
  const [value, setValue] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = rotating ? existingName : typedName;

  const reset = () => {
    setTypedName('');
    setValue('');
    setNameError(null);
    setError(null);
  };

  useEffect(() => {
    if (!open) reset();
  }, [open]);

  const handleClose = () => {
    if (saving) return;
    reset();
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!rotating) {
      const invalid = validateSecretName(name);
      if (invalid) {
        setNameError(invalid);
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      await putSecret(name, value);
      reset();
      onSaved(name);
      onClose();
    } catch (e) {
      setError(
        e && typeof e === 'object' && 'message' in e && typeof e.message === 'string'
          ? e.message
          : 'An unexpected error occurred',
      );
    } finally {
      setSaving(false);
    }
  };

  const overwrites = !rotating && !nameError && existingNames.includes(typedName) && validateSecretName(typedName) === null;
  const nameHelper = nameError ?? (overwrites ? OVERWRITE_HELPER : undefined);

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      {open && (
        <>
          <DialogTitle>{rotating ? `Rotate ${existingName}` : 'Add secret'}</DialogTitle>
          <Box component="form" onSubmit={handleSubmit} noValidate>
            <DialogContent>
              <Box display="flex" flexDirection="column" gap={3} sx={{ pt: 1 }}>
                {error && <Alert severity="error">{error}</Alert>}
                <TextField
                  label="Name"
                  required={!rotating}
                  value={name}
                  onChange={(e) => {
                    setTypedName(e.target.value);
                    setNameError(null);
                  }}
                  onBlur={() => {
                    if (!rotating && typedName) setNameError(validateSecretName(typedName));
                  }}
                  disabled={rotating || saving}
                  error={Boolean(nameError)}
                  helperText={nameHelper}
                  autoFocus={!rotating}
                />
                <TextField
                  label="Value"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  disabled={saving}
                  autoFocus={rotating}
                />
                <Typography variant="body2" color="text.secondary">
                  {rotating ? ROTATE_COPY : ADD_COPY}
                </Typography>
              </Box>
            </DialogContent>
            <DialogActions>
              <Button variant="ghost" onClick={handleClose} disabled={saving}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={!value || saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </DialogActions>
          </Box>
        </>
      )}
    </Dialog>
  );
}
