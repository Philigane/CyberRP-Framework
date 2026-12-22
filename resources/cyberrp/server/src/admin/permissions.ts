import type { AdminGroup } from './groups';

import type { Permission } from '@cyberrp/sdk/types';

export type { Permission };

const admin = new Set<Permission>([
  'eyeGlow', 'position', 'teleport', 'noclip', 'unstuck', 'kick', 'ban',
  'players', 'give', 'vehicle', 'worldLocal', 'worldServer', 'health', 'world', 'bank', 'jobs', 'vehicles', 'announce',
]);
const grants: Record<AdminGroup, ReadonlySet<Permission>> = {
  user: new Set(),
  admin,
  superadmin: admin,
};

export const hasPermission = (group: AdminGroup, permission: Permission) =>
  grants[group]?.has(permission) ?? false;

export const canModerate = (actor: AdminGroup, target: AdminGroup) =>
  target !== 'superadmin' || actor === 'superadmin';
