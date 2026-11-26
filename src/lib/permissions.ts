import type { Role } from './schemas';

export interface Permissions {
  canViewDashboard: boolean;
  canControlManualAndTimer: boolean;
  canConfigureAutoAndThresholds: boolean;
  canManagePersonalNotifications: boolean;
  canManageUsers: boolean;
  canManageDevicesAndAudit: boolean;
}

export function getRolePermissions(role: Role): Permissions {
  switch (role) {
    case 'owner':
      return {
        canViewDashboard: true,
        canControlManualAndTimer: true,
        canConfigureAutoAndThresholds: true,
        canManagePersonalNotifications: true,
        canManageUsers: true,
        canManageDevicesAndAudit: true,
      };
    case 'operator':
      return {
        canViewDashboard: true,
        canControlManualAndTimer: true,
        canConfigureAutoAndThresholds: false,
        canManagePersonalNotifications: true,
        canManageUsers: false,
        canManageDevicesAndAudit: false,
      };
    case 'pengamat':
    default:
      return {
        canViewDashboard: true,
        canControlManualAndTimer: false,
        canConfigureAutoAndThresholds: false,
        canManagePersonalNotifications: true,
        canManageUsers: false,
        canManageDevicesAndAudit: false,
      };
  }
}

export function getRestrictedReason(action: keyof Permissions, role: Role): string | null {
  const perms = getRolePermissions(role);
  if (perms[action]) return null;

  if (action === 'canConfigureAutoAndThresholds') {
    return 'Hanya owner yang dapat mengubah ambang dan mode otomatis';
  }
  if (action === 'canControlManualAndTimer') {
    return 'Pengamat hanya dapat memantau data';
  }
  if (action === 'canManageUsers' || action === 'canManageDevicesAndAudit') {
    return 'Hanya owner';
  }
  return 'Akses tidak diizinkan';
}
