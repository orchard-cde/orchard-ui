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
  /** Whether the type's config has `machineTypeMapping`; the server rejects the key otherwise. */
  machineTypes: boolean;
}

/** The one key the form renders as its own JSON input instead of a key-value row. */
export const MACHINE_TYPES_KEY = 'machineTypeMapping';

export const PROVIDER_TYPE_ORDER: readonly ProviderTypeId[] = [
  'qemu-local',
  'aws-ec2',
  'azure-vm',
  'gcp-compute',
  'container',
  'kubernetes',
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
    machineTypes: true,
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
    machineTypes: true,
  },
  'azure-vm': {
    label: 'Azure VM',
    keys: ['subscriptionId', 'resourceGroup', 'location'],
    sensitive: [],
    machineTypes: true,
  },
  'gcp-compute': {
    label: 'Google Compute Engine',
    keys: ['project', 'zone', 'imageFamily', 'imageProject'],
    sensitive: [],
    machineTypes: true,
  },
  container: {
    label: 'Container (local)',
    keys: ['defaultImage', 'workspaceRoot', 'engineUrl'],
    sensitive: [],
    machineTypes: true,
  },
  kubernetes: {
    label: 'Kubernetes',
    keys: [
      'namespace',
      'builderImage',
      'buildkitImage',
      'pauseImage',
      'storageClass',
      'kubeconfig',
      'readyTimeoutSeconds',
      'setupTimeoutSeconds',
      'buildTimeoutSeconds',
      'deleteTimeoutSeconds',
      'closeDrainTimeoutSeconds',
      'apiRetries',
      'apiRetryDelayMillis',
      'apiRetryTimeoutSeconds',
    ],
    sensitive: [],
    machineTypes: false,
  },
};
