'use client';

import IconButton from '@mui/material/IconButton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import { Pencil } from 'lucide-react';
import { PROVIDER_SCHEMAS } from '@/lib/providers/schema';
import { formatDate } from '@/lib/formatDate';
import type { ProviderInstance } from '@/types/orchard';

export interface ProvidersTableProps {
  providers: ProviderInstance[];
  onEdit: (provider: ProviderInstance) => void;
}

export default function ProvidersTable({ providers, onEdit }: ProvidersTableProps) {
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Name</TableCell>
          <TableCell>Type</TableCell>
          <TableCell>Last updated</TableCell>
          <TableCell>Actions</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {providers.map((provider) => {
          // The server may know types this UI has no form for.
          const schema = PROVIDER_SCHEMAS[provider.type];
          return (
            <TableRow key={provider.id}>
              <TableCell sx={{ fontFamily: 'monospace' }}>{provider.name}</TableCell>
              <TableCell>{schema?.label ?? provider.type}</TableCell>
              <TableCell>{formatDate(provider.updatedAt)}</TableCell>
              <TableCell>
                {/* A span keeps the hint visible: disabled buttons do not fire pointer events. */}
                <Tooltip title={schema ? '' : 'This provider type is not supported by this UI'}>
                  <span>
                    <IconButton
                      aria-label={`Edit ${provider.name}`}
                      disabled={!schema}
                      onClick={() => onEdit(provider)}
                    >
                      <Pencil size={18} />
                    </IconButton>
                  </span>
                </Tooltip>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
