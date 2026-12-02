import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import MuiLink from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import type { SecretWarning } from '@/types/orchard';

export interface MissingSecretsPanelProps {
  warnings: SecretWarning[] | undefined;
}

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

export default function MissingSecretsPanel({ warnings }: MissingSecretsPanelProps) {
  if (!warnings || warnings.length === 0) return null;

  return (
    <Alert severity="warning" sx={{ mt: 3 }}>
      <AlertTitle>Missing secrets</AlertTitle>
      <Typography variant="body2">
        This grove declares secrets you have not stored. It runs without them.
      </Typography>
      <Box component="ul" sx={{ my: 1, pl: 3 }}>
        {warnings.map((warning) => (
          <li key={warning.name}>
            <Typography component="span" variant="body2" sx={{ fontFamily: 'monospace' }}>
              {warning.name}
            </Typography>
            {warning.description && (
              <Typography component="span" variant="body2">
                {' '}
                {warning.description}
              </Typography>
            )}
            {warning.documentationUrl &&
              (isHttpUrl(warning.documentationUrl) ? (
                <>
                  {' '}
                  <MuiLink
                    href={warning.documentationUrl}
                    target="_blank"
                    rel="noreferrer"
                    color="inherit"
                    underline="always"
                  >
                    Documentation
                  </MuiLink>
                </>
              ) : (
                <Typography component="span" variant="body2">
                  {' '}
                  {warning.documentationUrl}
                </Typography>
              ))}
          </li>
        ))}
      </Box>
      <MuiLink component={Link} href="/secrets" color="inherit" underline="always">
        Manage secrets
      </MuiLink>
    </Alert>
  );
}
