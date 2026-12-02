'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import { Plus } from 'lucide-react';
import Button from '@/components/common/Button';
import ErrorAlert from '@/components/common/ErrorAlert';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import SecretDialog from '@/components/secrets/SecretDialog';
import SecretsTable from '@/components/secrets/SecretsTable';
import { deleteSecret, listSecrets } from '@/lib/api/secrets';
import type { ApiError, SecretResponse } from '@/types/orchard';

type DialogState = { mode: 'add' } | { mode: 'rotate'; name: string } | null;

const byName = (a: SecretResponse, b: SecretResponse) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

export default function SecretsPage() {
  const [secrets, setSecrets] = useState<SecretResponse[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const latestFetch = useRef(0);

  const load = useCallback(async (initial: boolean, action = 'Saved') => {
    const id = ++latestFetch.current;
    try {
      const data = await listSecrets();
      if (id !== latestFetch.current) return;
      setSecrets([...data].sort(byName));
      setLoadError(null);
      setRefreshError(null);
      setDeleteError(null);
    } catch (e) {
      if (id !== latestFetch.current) return;
      if (initial) {
        setLoadError((e as ApiError).message);
      } else {
        setRefreshError(`${action}, but the list could not be refreshed`);
      }
    }
    setLoading(false);
  }, []);

  const refresh = useCallback((action?: string) => load(false, action), [load]);

  useEffect(() => {
    void load(true);
  }, [load]);

  const handleSaved = (name: string) => {
    setNotice(dialog?.mode === 'rotate' ? `${name} rotated` : `${name} saved`);
    void refresh('Saved');
  };

  const handleConfirmDelete = async () => {
    if (deleting === null || deletePending) return;
    const name = deleting;
    setDeletePending(true);
    setDeleteError(null);
    try {
      await deleteSecret(name);
      setDeleting(null);
      setNotice(`${name} deleted`);
      await refresh('Deleted');
    } catch (e) {
      setDeleting(null);
      setDeleteError((e as ApiError).message);
    } finally {
      setDeletePending(false);
    }
  };

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="h4">Secrets</Typography>
        <Button variant="primary" startIcon={<Plus size={18} />} onClick={() => setDialog({ mode: 'add' })}>
          Add secret
        </Button>
      </Box>
      <Typography color="text.secondary" mb={3}>
        Values are stored encrypted and injected into your groves. They are never shown again after you save them.
      </Typography>

      {loadError && <ErrorAlert message={loadError} />}
      {deleteError && <ErrorAlert message={deleteError} />}
      {refreshError && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button variant="ghost" size="sm" onClick={() => refresh()}>
              Retry
            </Button>
          }
        >
          {refreshError}
        </Alert>
      )}
      {loading && <LoadingSpinner />}

      {!loading && secrets !== null && secrets.length === 0 && (
        <Box textAlign="center" py={8}>
          <Typography variant="h6" color="text.secondary">
            No secrets yet. Add one to make it available to your groves.
          </Typography>
        </Box>
      )}

      {secrets !== null && secrets.length > 0 && (
        <SecretsTable
          secrets={secrets}
          onRotate={(name) => setDialog({ mode: 'rotate', name })}
          onDelete={setDeleting}
        />
      )}

      <SecretDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        onSaved={handleSaved}
        existingNames={(secrets ?? []).map((s) => s.name)}
        existingName={dialog?.mode === 'rotate' ? dialog.name : undefined}
      />

      <Dialog open={deleting !== null} onClose={() => !deletePending && setDeleting(null)}>
        <DialogTitle>{`Delete ${deleting ?? ''}?`}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Groves that declare it will report it as missing on their next start.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="ghost" onClick={() => setDeleting(null)} disabled={deletePending}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deletePending}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        key={notice}
        open={notice !== null}
        autoHideDuration={4000}
        onClose={() => setNotice(null)}
        message={notice}
        ContentProps={{ sx: { bgcolor: 'var(--color-foreground)', color: 'var(--color-background)' } }}
      />
    </Box>
  );
}
