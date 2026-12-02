'use client';

import IconButton from '@mui/material/IconButton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import { RefreshCw, Trash2 } from 'lucide-react';
import { formatDate } from '@/lib/formatDate';
import type { SecretResponse } from '@/types/orchard';

export interface SecretsTableProps {
  secrets: SecretResponse[];
  onRotate: (name: string) => void;
  onDelete: (name: string) => void;
}

export default function SecretsTable({ secrets, onRotate, onDelete }: SecretsTableProps) {
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Name</TableCell>
          <TableCell>Created</TableCell>
          <TableCell>Last rotated</TableCell>
          <TableCell>Actions</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {secrets.map((secret) => (
          <TableRow key={secret.name}>
            <TableCell sx={{ fontFamily: 'monospace' }}>{secret.name}</TableCell>
            <TableCell>{formatDate(secret.createdAt)}</TableCell>
            <TableCell>{formatDate(secret.rotatedAt)}</TableCell>
            <TableCell>
              <IconButton aria-label={`Rotate ${secret.name}`} onClick={() => onRotate(secret.name)}>
                <RefreshCw size={18} />
              </IconButton>
              <IconButton aria-label={`Delete ${secret.name}`} onClick={() => onDelete(secret.name)}>
                <Trash2 size={18} />
              </IconButton>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
