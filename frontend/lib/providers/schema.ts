import type { ProviderTypeId } from '@/types/orchard';

// Key names mirror the typed config records in orchard's nursery module. They feed the key
// suggestions and the redaction, nothing else: the server decides which keys are required and
// which values are valid.

export interface ProviderTypeSchema {
  label: string;
  /** Suggested keys for the key-value rows. */
  keys: readonly string[];
  /** Keys whose stored values are shown redacted. */
  sensitive: readonly string[];
}

/** The one key the form renders as its own JSON input instead of a key-value row. */
export const MACHINE_TYPES_KEY = 'machineTypeMapping';

export const PROVIDER_TYPE_ORDER: readonly ProviderTypeId[] = [
  'qemu-local',
  'aws-ec2',
  'azure-vm',
  'gcp-compute',
  'container',
];

export const PROVIDER_SCHEMAS: Record<ProviderTypeId, ProviderTypeSchema> = {
  'qemu-local': {
    label: 'QEMU (local VM)',
    keys: [
      'qemuBinary',
      'qemuImgBinary',
      'baseImagePath',
      'vmStoragePath',
      'cloudInitTemplatePath',
      'sshPortRangeStart',
      'sshPortRangeEnd',
      'vncPortRangeStart',
      'enableKvm',
      'sshPublicKey',
      'serialOutput',
      'autoProvision',
      'sshKeyPath',
    ],
    sensitive: [],
  },
  'aws-ec2': {
    label: 'AWS EC2',
    keys: [
      'region',
      'accountId',
      'amiId',
      'keyPairName',
      'securityGroupId',
      'subnetId',
      'ipMode',
      'sshKeyPath',
      'accessKeyId',
      'secretAccessKey',
    ],
    sensitive: ['secretAccessKey'],
  },
  'azure-vm': {
    label: 'Azure VM',
    keys: ['subscriptionId', 'resourceGroup', 'location'],
    sensitive: [],
  },
  'gcp-compute': {
    label: 'Google Compute Engine',
    keys: ['project', 'zone', 'imageFamily', 'imageProject'],
    sensitive: [],
  },
  container: {
    label: 'Container (local)',
    keys: ['defaultImage', 'workspaceRoot', 'engineUrl'],
    sensitive: [],
  },
};
