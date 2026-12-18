import { hookNavigator, hookRoute, NavigatorNode } from '@c8y/ngx-components';
import { provideModalServices } from '~helpers/modal-providers';
import { TenantOptionManagementService } from './tenant-option-management.service';

export const TenantOptionManagementProviders = [
  TenantOptionManagementService,
  ...provideModalServices(),
  hookRoute({
    path: 'tenant-option-management',
    loadComponent: () =>
      import('./tenant-option-management.component').then((m) => m.TenantOptionManagementComponent),
  }),
  hookNavigator(
    new NavigatorNode({
      icon: 'cloud-settings',
      path: 'tenant-option-management',
      label: 'Options',
      parent: 'Settings',
    })
  ),
];

/** @deprecated Use TenantOptionManagementProviders instead */
export const TenantOptionManagementModule = TenantOptionManagementProviders;
