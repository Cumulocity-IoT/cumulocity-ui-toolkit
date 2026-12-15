import {
  DynamicComponentErrorStrategy,
  type DynamicWidgetDefinition,
  hookWidget,
} from '@c8y/ngx-components';
import { gettext } from '@c8y/ngx-components/gettext';
import { provideModalServices } from '~helpers/modal-providers';
import { PREVIEW_IMAGE } from './preview-image';

export const QUERY_GRID_WIDGET_ID = 'ps.query-grid';

export const QueryGridWidgetPluginProviders = [
  // the property selector in the configuration can open ngx-bootstrap modals
  ...provideModalServices(),
  hookWidget({
    id: QUERY_GRID_WIDGET_ID,
    label: gettext('Query grid'),
    description: gettext(
      'Lists devices and assets from an inventory query, with badges, progress bars, links and other cell types, and filters that run on the server.'
    ),
    previewImage: PREVIEW_IMAGE,
    loadComponent: () =>
      import('./widget/query-grid-widget.component').then((m) => m.QueryGridWidgetComponent),
    loadConfigComponent: () =>
      import('./config/query-grid-config.component').then((m) => m.QueryGridConfigComponent),
    errorStrategy: DynamicComponentErrorStrategy.OVERLAY_ERROR,
    data: {
      settings: {
        noNewWidgets: false,
        widgetDefaults: {
          _width: 12,
          _height: 6,
        },
        ng1: {
          options: {
            noDeviceTarget: false,
            deviceTargetNotRequired: true,
            groupsSelectable: true,
          },
        },
      },
    },
  } satisfies DynamicWidgetDefinition),
];
