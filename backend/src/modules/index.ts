export interface BackendModuleDescriptor {
  name: string;
  mountPath: string;
  ownerTeam: string;
  plannedPrRange: string;
  status: 'FOUNDATION_READY';
}

export const BACKEND_MODULE_MANIFEST: BackendModuleDescriptor[] = [
  { name: 'auth', mountPath: '/auth', ownerTeam: 'Core Security', plannedPrRange: 'PR 112-113', status: 'FOUNDATION_READY' },
  { name: 'users', mountPath: '/users', ownerTeam: 'Core Security', plannedPrRange: 'PR 112-114', status: 'FOUNDATION_READY' },
  { name: 'properties', mountPath: '/properties', ownerTeam: 'Marketplace Core', plannedPrRange: 'PR 001-030', status: 'FOUNDATION_READY' },
  { name: 'notifications', mountPath: '/notifications', ownerTeam: 'Platform Core', plannedPrRange: 'PR 114', status: 'FOUNDATION_READY' },
  { name: 'buyer', mountPath: '/buyer', ownerTeam: 'Member 1', plannedPrRange: 'PR 001-010', status: 'FOUNDATION_READY' },
  { name: 'seller', mountPath: '/seller', ownerTeam: 'Member 1', plannedPrRange: 'PR 011-020', status: 'FOUNDATION_READY' },
  { name: 'tenant', mountPath: '/tenant', ownerTeam: 'Member 1', plannedPrRange: 'PR 021-030', status: 'FOUNDATION_READY' },
  { name: 'owner', mountPath: '/owner', ownerTeam: 'Member 2', plannedPrRange: 'PR 031-040', status: 'FOUNDATION_READY' },
  { name: 'agent', mountPath: '/agent', ownerTeam: 'Member 2', plannedPrRange: 'PR 041-050', status: 'FOUNDATION_READY' },
  { name: 'builder', mountPath: '/builder', ownerTeam: 'Member 2', plannedPrRange: 'PR 051-060', status: 'FOUNDATION_READY' },
  { name: 'verification', mountPath: '/verification', ownerTeam: 'Member 3', plannedPrRange: 'PR 061-070', status: 'FOUNDATION_READY' },
  { name: 'finance', mountPath: '/finance', ownerTeam: 'Member 3', plannedPrRange: 'PR 071-080', status: 'FOUNDATION_READY' },
  { name: 'legal', mountPath: '/legal', ownerTeam: 'Member 3', plannedPrRange: 'PR 081-090', status: 'FOUNDATION_READY' },
  { name: 'marketing', mountPath: '/marketing', ownerTeam: 'Member 4', plannedPrRange: 'PR 091-100', status: 'FOUNDATION_READY' },
  { name: 'analytics', mountPath: '/analytics', ownerTeam: 'Member 4', plannedPrRange: 'PR 101-110', status: 'FOUNDATION_READY' },
  { name: 'admin', mountPath: '/admin', ownerTeam: 'Member 4', plannedPrRange: 'PR 111-120', status: 'FOUNDATION_READY' },
];
