'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import { Plus } from 'lucide-react';
import Button from '@/components/common/Button';
import ErrorAlert from '@/components/common/ErrorAlert';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import ProviderDialog from '@/components/nursery/ProviderDialog';
import ProvidersTable from '@/components/nursery/ProvidersTable';
import { listProviders } from '@/lib/api/providers';
import { errorMessage } from '@/lib/errorMessage';
import type { ProviderInstance } from '@/types/orchard';

type DialogState = { mode: 'add' } | { mode: 'edit'; provider: ProviderInstance } | null;

const byName = (a: ProviderInstance, b: ProviderInstance) =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : 0;

export default function NurseryPage() {
  const [providers, setProviders] = useState<ProviderInstance[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);

  const latestFetch = useRef(0);

  const load = useCallback(async (initial: boolean) => {
    const id = ++latestFetch.current;
    try {
      const data = await listProviders();
      if (id !== latestFetch.current) return;
      setProviders([...data].sort(byName));
      setError(null);
      setRefreshError(null);
    } catch (e) {
      if (id !== latestFetch.current) return;
      if (initial) {
        setError(errorMessage(e));
      } else {
        setRefreshError('Saved, but the list could not be refreshed');
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  // The saved provider goes into the list at once, so a failed refresh cannot show the pre-save
  // config. The refresh that follows supersedes any fetch that started before the save.
  const handleSaved = (saved: ProviderInstance) => {
    setProviders((prev) => (prev ? [...prev.filter((p) => p.id !== saved.id), saved].sort(byName) : prev));
    setNotice(dialog?.mode === 'edit' ? `${saved.name} updated` : `${saved.name} added`);
    void load(false);
  };

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
        <Typography variant="h4">Nursery</Typography>
        <Button variant="primary" startIcon={<Plus size={18} />} onClick={() => setDialog({ mode: 'add' })}>
          Add provider
        </Button>
      </Box>
      <Typography color="text.secondary" mb={2}>
        Providers are where plots are grown. Each one is a named configuration of a provider type.
      </Typography>

      {error && <ErrorAlert message={error} />}
      {refreshError && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button variant="ghost" size="sm" onClick={() => void load(false)}>
              Retry
            </Button>
          }
        >
          {refreshError}
        </Alert>
      )}
      {loading && <LoadingSpinner />}

      {!loading && providers !== null && providers.length === 0 && (
        <Box textAlign="center" py={8}>
          <Typography variant="h6" color="text.secondary">
            No providers yet. Add one to configure where groves can be planted.
          </Typography>
        </Box>
      )}

      {providers !== null && providers.length > 0 && (
        <ProvidersTable
          providers={providers}
          onEdit={(provider) => setDialog({ mode: 'edit', provider })}
        />
      )}

      <ProviderDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        onSaved={handleSaved}
        existing={dialog?.mode === 'edit' ? dialog.provider : undefined}
      />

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
