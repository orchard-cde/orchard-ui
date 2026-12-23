import type { ProviderTypeId } from '@/types/orchard';

// Field lists mirror the typed config records in orchard's nursery module
// (QemuConfig, Ec2Config, AzureConfig, GoogleComputeConfig, ContainerConfig) and
// the "Config fields" table in orchard's docs/usage/using-orchard.md. The server
// is the authority: it rejects anything these records would reject.
//
// kind: 'text' string, 'int' whole number (sent as a string), 'bool' true/false
// (sent as a string), 'enum' one of `options`, 'json' a JSON object whose leaves
// are strings (used for machineTypeMapping).
// nullable: the server accepts null; a blank field is sent as null.

export type FieldKind = 'text' | 'int' | 'bool' | 'enum' | 'json';

export interface ProviderField {
  key: string;
  label: string;
  kind: FieldKind;
  nullable?: boolean;
  /** Rendered as its own input outside the key-value rows (e.g. machine types). */
  standalone?: boolean;
  /** Displayed redacted when editing; the full value is never put in the input. */
  sensitive?: boolean;
  /** The form must send a non-blank value. Shown as "Required." in the hint. */
  required?: boolean;
  /** A blank value is sent as an empty string. */
  blankAllowed?: boolean;
  /** json fields only: every object key must be a whole number (the server binds Map<Integer, …>). */
  intKeys?: boolean;
  /**
   * json fields only: the shape of each map value; "string" means a string; an object means an
   * object with exactly these keys, each a string.
   */
  mapValue?: 'string' | { keys: readonly string[] };
  options?: readonly string[];
  helper?: string;
}

export interface ProviderTypeSchema {
  label: string;
  fields: readonly ProviderField[];
}

const CPU_KEYED_STRING =
  'JSON object keyed by CPU count, e.g. {"2": "t3.small"}. Blank uses the defaults.';
const CPU_KEYED_SHAPE =
  'JSON object keyed by CPU count, e.g. {"2": {"memoryMb": "4096", "diskGb": "40"}}. Blank uses the defaults.';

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
    fields: [
      { key: 'qemuBinary', label: 'QEMU binary', kind: 'text' },
      { key: 'qemuImgBinary', label: 'qemu-img binary', kind: 'text' },
      { key: 'baseImagePath', label: 'Base image path', kind: 'text' },
      { key: 'vmStoragePath', label: 'VM storage path', kind: 'text' },
      { key: 'cloudInitTemplatePath', label: 'Cloud-init template path', kind: 'text' },
      { key: 'sshPortRangeStart', label: 'SSH port range start', kind: 'int' },
      { key: 'sshPortRangeEnd', label: 'SSH port range end', kind: 'int' },
      { key: 'vncPortRangeStart', label: 'VNC port range start', kind: 'int' },
      {
        key: 'machineTypeMapping',
        standalone: true,
        required: true,
        label: 'Machine types',
        kind: 'json',
        nullable: true,
        intKeys: true,
        mapValue: { keys: ['memoryMb', 'diskGb'] },
        helper: CPU_KEYED_SHAPE,
      },
      { key: 'enableKvm', label: 'Enable KVM', kind: 'bool' },
      { key: 'sshPublicKey', label: 'SSH public key', kind: 'text', blankAllowed: true },
      { key: 'serialOutput', label: 'Serial output', kind: 'text' },
      { key: 'autoProvision', label: 'Auto-provision', kind: 'bool' },
      {
        key: 'sshKeyPath',
        label: 'SSH private key path',
        kind: 'text',
        nullable: true,
      },
    ],
  },
  'aws-ec2': {
    label: 'AWS EC2',
    fields: [
      {
        key: 'region',
        label: 'Region',
        kind: 'text',
        required: true,
        helper: 'For example us-east-1.',
      },
      {
        key: 'accountId',
        label: 'AWS account ID',
        kind: 'text',
        required: true,
        helper: 'The 12-digit account the instances are launched in.',
      },
      { key: 'amiId', label: 'AMI ID', kind: 'text' },
      { key: 'keyPairName', label: 'Key pair name', kind: 'text' },
      { key: 'securityGroupId', label: 'Security group ID', kind: 'text' },
      { key: 'subnetId', label: 'Subnet ID', kind: 'text' },
      {
        key: 'machineTypeMapping',
        standalone: true,
        required: true,
        label: 'Instance types',
        kind: 'json',
        nullable: true,
        intKeys: true,
        mapValue: 'string',
        helper: CPU_KEYED_STRING,
      },
      {
        key: 'ipMode',
        label: 'IP mode',
        kind: 'enum',
        options: ['AUTO', 'PUBLIC', 'PRIVATE'],
      },
      {
        key: 'sshKeyPath',
        label: 'SSH private key path',
        kind: 'text',
        nullable: true,
        helper: 'Blank means the provider reports itself unavailable.',
      },
      {
        key: 'accessKeyId',
        label: 'Access key ID',
        kind: 'text',
        helper: 'Static key pair, for when orchard has no ambient AWS identity.',
      },
      {
        key: 'secretAccessKey',
        label: 'Secret access key',
        kind: 'text',
        sensitive: true,
        helper: 'Stored in the config map. Shown redacted.',
      },
    ],
  },
  'azure-vm': {
    label: 'Azure VM',
    fields: [
      { key: 'subscriptionId', label: 'Subscription ID', kind: 'text' },
      { key: 'resourceGroup', label: 'Resource group', kind: 'text' },
      { key: 'location', label: 'Location', kind: 'text', helper: 'For example eastus.' },
      {
        key: 'machineTypeMapping',
        standalone: true,
        required: true,
        label: 'VM sizes',
        kind: 'json',
        nullable: true,
        intKeys: true,
        mapValue: 'string',
        helper: CPU_KEYED_STRING,
      },
    ],
  },
  'gcp-compute': {
    label: 'Google Compute Engine',
    fields: [
      { key: 'project', label: 'Project ID', kind: 'text' },
      { key: 'zone', label: 'Zone', kind: 'text', helper: 'For example us-central1-a.' },
      {
        key: 'machineTypeMapping',
        standalone: true,
        required: true,
        label: 'Machine types',
        kind: 'json',
        nullable: true,
        intKeys: true,
        mapValue: 'string',
        helper: CPU_KEYED_STRING,
      },
      { key: 'imageFamily', label: 'Image family', kind: 'text', helper: 'For example ubuntu-2204-lts.' },
      {
        key: 'imageProject',
        label: 'Image project',
        kind: 'text',
        helper: 'Project hosting the image family, for example ubuntu-os-cloud.',
      },
    ],
  },
  container: {
    label: 'Container (local)',
    fields: [
      {
        key: 'defaultImage',
        label: 'Default base image',
        kind: 'text',
        required: true,
        helper: 'Used for groves without a devcontainer.json or devfile. For example mcr.microsoft.com/devcontainers/base:ubuntu.',
      },
      {
        key: 'workspaceRoot',
        label: 'Workspace root',
        kind: 'text',
        nullable: true,
        helper: 'Host directory for plot workspaces. Blank uses ~/.orchard/plots on the server.',
      },
      {
        key: 'engineUrl',
        label: 'Engine URL',
        kind: 'text',
        nullable: true,
        helper: 'unix:// or tcp:// endpoint. Blank uses the environment engine.',
      },
      {
        key: 'machineTypeMapping',
        standalone: true,
        required: true,
        label: 'Machine types',
        kind: 'json',
        nullable: true,
        intKeys: true,
        mapValue: { keys: ['memoryMb'] },
        helper: 'JSON object keyed by CPU count, e.g. {"2": {"memoryMb": "4096"}}. Blank uses the defaults.',
      },
    ],
  },
};

/**
 * Hint text for a key-value row: the field's own helper, the expected kind, and what a
 * blank value means. Shown under the value input for every known key.
 */
export function hintFor(field: ProviderField): string {
  const parts: string[] = [];
  if (field.helper) parts.push(field.helper);
  switch (field.kind) {
    case 'int':
      parts.push('Whole number.');
      break;
    case 'bool':
      parts.push('true or false.');
      break;
    case 'enum':
      parts.push(`One of ${(field.options ?? []).join(', ')}.`);
      break;
    case 'json':
      parts.push('JSON object.');
      break;
    case 'text':
      break;
  }
  if (field.blankAllowed) parts.push('Blank sends an empty string.');
  else if (field.required) parts.push('Required.');
  else if (field.nullable) parts.push('Blank sends null.');
  return parts.join(' ');
}

/** Keys the form must send a non-blank value for. Name and type are always required and are not keys. */
export function requiredKeys(schema: ProviderTypeSchema): string[] {
  return schema.fields.filter((field) => field.required).map((field) => field.key);
}

