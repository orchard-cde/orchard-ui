'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Grid from '@mui/material/Grid';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import { Plus } from 'lucide-react';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import ErrorAlert from '@/components/common/ErrorAlert';
import CommonButton from '@/components/common/Button';
import BeeCard from '@/components/bees/BeeCard';
import AttachBeeDialog from '@/components/bees/AttachBeeDialog';
import GroveStateStepper from '@/components/groves/GroveStateStepper';
import MissingSecretsPanel from '@/components/groves/MissingSecretsPanel';
import SshConfigBlock from '@/components/groves/SshConfigBlock';
import StatusChip from '@/components/groves/StatusChip';
import { getGrove, getSshConfig, stopGrove } from '@/lib/api/groves';
import { listBees } from '@/lib/api/bees';
import { useGroveEvents, type BeeEvent, type BeeRemovedEvent } from '@/lib/events/useGroveEvents';
import type { GroveResponse, GroveState, ApiError, BeeResponse, BeeState } from '@/types/orchard';
import { BEE_STATE_ORDER } from '@/types/orchard';

export default function GroveDetailView() {
  // In a Next.js static export, the [id] dynamic route is emitted only as the
  // "_" placeholder, so useParams().id resolves to "_" rather than the real
  // segment. Read the id from the live pathname instead so deep links and the
  // "Open" navigation resolve the actual grove id.
  const pathname = usePathname();
  const groveId = pathname.split('/').filter(Boolean).pop() ?? '';

  const [grove, setGrove] = useState<GroveResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentState, setCurrentState] = useState<GroveState>('PREPARING');
  const [sshConfig, setSshConfig] = useState<string | null>(null);
  const [sshError, setSshError] = useState<string | null>(null);
  const [sshFetched, setSshFetched] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [bees, setBees] = useState<BeeResponse[]>([]);
  const [beeLoading, setBeeLoading] = useState(true);
  const [beeError, setBeeError] = useState<string | null>(null);
  const [attachDialogOpen, setAttachDialogOpen] = useState(false);

  // fetchGenerationRef ensures only the most recently issued fetchBees()
  // commits. pendingPatchesRef/pendingRemovalsRef hold SSE patches and
  // removals recorded since the last dispatched fetch, so a fetch that
  // lands after one (even for a bee not yet in its own snapshot) can
  // overlay/filter it instead of discarding it.
  const fetchGenerationRef = useRef(0);
  const pendingPatchesRef = useRef<Map<string, BeeState>>(new Map());
  const pendingRemovalsRef = useRef<Set<string>>(new Set());

  const handleBeeEvent = useCallback((e: BeeEvent) => {
    pendingPatchesRef.current.set(e.beeId, e.newState);
    setBees((prev) =>
      prev.map((b) => (b.id === e.beeId ? { ...b, state: e.newState } : b)),
    );
  }, []);

  const handleBeeRemoved = useCallback((e: BeeRemovedEvent) => {
    pendingPatchesRef.current.delete(e.beeId);
    pendingRemovalsRef.current.add(e.beeId);
    setBees((prev) => prev.filter((b) => b.id !== e.beeId));
  }, []);

  const { event: sseEvent, error: sseError, connecting } = useGroveEvents(groveId, {
    onBeeEvent: handleBeeEvent,
    onBeeRemoved: handleBeeRemoved,
  });
  const isFlourishing = currentState === 'FLOURISHING';

  const swarmSummary = useMemo(() => {
    const byState = bees.reduce<Record<string, number>>((acc, b) => {
      acc[b.state] = (acc[b.state] ?? 0) + 1;
      return acc;
    }, {});
    const sortedByState = BEE_STATE_ORDER
      .filter((state) => byState[state] !== undefined)
      .map((state) => [state, byState[state]] as const);
    return { totalBees: bees.length, byState, sortedByState };
  }, [bees]);

  useEffect(() => {
    getGrove(groveId)
      .then((data) => {
        setGrove(data);
        setCurrentState(data.state);
      })
      .catch((e: ApiError) => setError(e.message))
      .finally(() => setLoading(false));
  }, [groveId]);

  const fetchBees = () => {
    const requestId = ++fetchGenerationRef.current;
    // Only patches/removals that arrive between this dispatch and its own
    // response should be preserved. Anything recorded before now —
    // including from an earlier, now-superseded fetch — is guaranteed to
    // already be reflected in this request's server response, since the
    // SSE notification for it fires only after the server-side write, which
    // happens before this dispatch.
    pendingPatchesRef.current.clear();
    pendingRemovalsRef.current.clear();
    setBeeLoading(true);
    setBeeError(null);
    listBees(groveId)
      .then((data) => {
        if (fetchGenerationRef.current !== requestId) return;
        const patches = pendingPatchesRef.current;
        const removals = pendingRemovalsRef.current;
        let merged = patches.size === 0
          ? data
          : data.map((b) => (patches.has(b.id) ? { ...b, state: patches.get(b.id)! } : b));
        if (removals.size > 0) {
          merged = merged.filter((b) => !removals.has(b.id));
        }
        patches.clear();
        removals.clear();
        setBees(merged);
      })
      .catch((e: ApiError) => {
        if (fetchGenerationRef.current !== requestId) return;
        setBeeError(e.message);
      })
      .finally(() => {
        if (fetchGenerationRef.current !== requestId) return;
        setBeeLoading(false);
      });
  };

  useEffect(() => {
    if (sseEvent) {
      setCurrentState(sseEvent.newState);
      setActionLoading(false);
      if (sseEvent.newState === 'FLOURISHING') {
        // The plot gains its host while provisioning; refresh the load-time snapshot.
        getGrove(groveId).then(setGrove).catch(() => {});
      }
    }
  }, [sseEvent, groveId]);

  useEffect(() => {
    if (isFlourishing) {
      fetchBees();
    }
  }, [groveId, isFlourishing]);

  useEffect(() => {
    if (!actionLoading) return;
    const timer = setTimeout(() => {
      setActionLoading(false);
    }, 30000);
    return () => clearTimeout(timer);
  }, [actionLoading]);

  // FLOURISHING (live via SSE) implies a ROOTED plot, which is what ssh-config needs;
  // grove.plot is a load-time snapshot and may predate the plot being rooted.
  const sshReachable = isFlourishing && grove?.plot?.kind === 'VM';

  useEffect(() => {
    if (sshReachable && !sshFetched) {
      setSshFetched(true);
      getSshConfig(groveId)
        .then(setSshConfig)
        .catch((e: ApiError) => setSshError(e.message));
    }
  }, [sshReachable, groveId, sshFetched]);

  const handleStop = async () => {
    setActionLoading(true);
    setActionError(null);
    try {
      await stopGrove(groveId);
    } catch (e) {
      setActionError((e as ApiError).message);
      setActionLoading(false);
    }
  };

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorAlert message={error} />;
  if (!grove) return null;

  const plot = grove.plot;
  const resourceChips = [
    plot?.cpuCores != null ? `${plot.cpuCores} CPU` : null,
    plot?.memoryMb != null ? `${Math.round(plot.memoryMb / 1024)} GB RAM` : null,
    plot?.diskGb != null ? `${plot.diskGb} GB disk` : null,
  ].filter((label): label is string => label !== null);
  const substrate = plot?.kind === 'VM'
    ? plot.host && `${plot.host}:${plot.sshPort}`
    : plot?.runtime?.toLowerCase();

  return (
    <Box maxWidth={720}>
      <Box display="flex" alignItems="center" gap={2} mb={3}>
        <Typography variant="h4">{grove.name}</Typography>
        <StatusChip state={currentState} />
      </Box>

      {sseError && <ErrorAlert message={sseError} />}

      <GroveStateStepper currentState={currentState} connecting={connecting} />
      <MissingSecretsPanel warnings={grove.missingSecrets} />

      {isFlourishing && (
        <>
          <Divider sx={{ my: 3 }} />
          <Typography variant="h6" gutterBottom>Swarm</Typography>
          {beeError && <ErrorAlert message={beeError} />}
          {beeLoading ? (
            <LoadingSpinner />
          ) : (
            <>
              {swarmSummary.totalBees > 0 && (
                <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                  <Chip label={`${swarmSummary.totalBees} total`} variant="outlined" />
                  {swarmSummary.sortedByState.map(([state, count]) => (
                    <Chip key={state} label={`${count} ${state.toLowerCase()}`} variant="outlined" />
                  ))}
                </Stack>
              )}
              {bees.length > 0 ? (
                <Grid container spacing={2}>
                  {bees.map((bee) => (
                    <Grid size={{ xs: 12, md: 6 }} key={bee.id}>
                      <BeeCard bee={bee} onAction={fetchBees} />
                    </Grid>
                  ))}
                </Grid>
              ) : (
                !beeError && (
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    No bees attached. Click Attach Bee to get started.
                  </Typography>
                )
              )}
              <CommonButton
                variant="primary"
                size="sm"
                startIcon={<Plus size={16} />}
                onClick={() => setAttachDialogOpen(true)}
                sx={{ mt: 2 }}
              >
                Attach Bee
              </CommonButton>
            </>
          )}
          <AttachBeeDialog
            open={attachDialogOpen}
            onClose={() => {
              setAttachDialogOpen(false);
              fetchBees();
            }}
            groveId={groveId}
          />
        </>
      )}

      <Divider sx={{ my: 3 }} />

      <Typography variant="h6" gutterBottom>Repository</Typography>
      <Typography variant="body2" gutterBottom>
        {grove.repositoryUrl}
        {grove.branch ? ` @ ${grove.branch}` : ''}
      </Typography>

      {resourceChips.length > 0 && (
        <>
          <Divider sx={{ my: 3 }} />
          <Typography variant="h6" gutterBottom>Resources</Typography>
          <Stack direction="row" spacing={1}>
            {resourceChips.map((label) => (
              <Chip key={label} label={label} variant="outlined" />
            ))}
          </Stack>
        </>
      )}

      {substrate && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {substrate}
        </Typography>
      )}

      <Divider sx={{ my: 3 }} />
      <Typography variant="h6" gutterBottom>SSH Access</Typography>
      {sshError && <ErrorAlert message={sshError} />}
      {sshConfig ? (
        <SshConfigBlock config={sshConfig} />
      ) : (
        !sshError && (
          <Typography variant="body2" color="text.secondary">
            {plot?.kind === 'CONTAINER'
              ? 'Container groves are not reachable over SSH.'
              : 'Not ready yet — waiting for the plot to provision.'}
          </Typography>
        )
      )}

      {isFlourishing && (
        <>
          <Divider sx={{ my: 3 }} />
          <Typography variant="h6" gutterBottom>Actions</Typography>
          {actionError && <ErrorAlert message={actionError} />}
          <CommonButton
            variant="danger"
            size="sm"
            onClick={handleStop}
            disabled={actionLoading}
          >
            {actionLoading ? 'Stopping…' : 'Stop Grove'}
          </CommonButton>
        </>
      )}
    </Box>
  );
}
