import type { IManagedObject } from '@c8y/client';

export const CONFIG_VERSION = 1;

/** Upper bounds that keep a stored configuration, and the queries built from it, cheap. */
export const LIMITS = {
  columns: 30,
  /** Characters of the base query. */
  baseQuery: 2000,
  /** Characters of a template, a label or any other text setting. */
  text: 500,
  /** Entries of a list setting, e.g. badge values or select options. */
  listEntries: 50,
  /** Segments of a property path. */
  pathSegments: 8,
} as const;

/** The page sizes `c8y-data-grid` offers; it resets any other to the smallest. */
export const PAGE_SIZES = [25, 50, 100] as const;

/** Which part of the inventory the dashboard's asset narrows the list to. */
export type AssetScope = 'none' | 'children' | 'descendants';

export interface QueryGridConfig {
  configVersion: number;
  /**
   * Inventory query that selects the rows, e.g. `type eq 'c8y_Pump'`. Built with the
   * query builder; every column filter is ANDed with it.
   */
  baseQuery: string;
  /** With an asset selected for the widget (or the dashboard's asset): which part to list. */
  assetScope: AssetScope;
  pageSize: number;
  /** Seconds between automatic reloads; 0 = off. */
  refreshInterval: number;
  /** Free-text search across the columns that allow it. */
  showSearch: boolean;
  columns: QueryGridColumnConfig[];
  /** Set by the dashboard: the widget's asset. */
  device?: Pick<IManagedObject, 'id'> & Partial<IManagedObject>;
}

export interface QueryGridColumnConfig {
  /** Unique within the widget; also the key of the user's column settings. */
  id: string;
  header: string;
  /** Property path, e.g. `['c8y_Hardware', 'model']`. */
  path: string[];
  /** Column type id, e.g. `badge`. */
  type: string;
  /** The column type's settings. */
  config: Record<string, unknown>;
  sortable: boolean;
  /** Included in the free-text search. */
  searchable: boolean;
  filter?: QueryGridColumnFilterConfig;
}

export interface QueryGridColumnFilterConfig {
  /** Filter type id, e.g. `range`. */
  type: string;
  config: Record<string, unknown>;
}

export function defaultConfig(): QueryGridConfig {
  return {
    configVersion: CONFIG_VERSION,
    baseQuery: 'has(c8y_IsDevice)',
    assetScope: 'none',
    pageSize: 25,
    refreshInterval: 0,
    showSearch: true,
    columns: [
      {
        id: 'name',
        header: 'Name',
        path: ['name'],
        type: 'link',
        config: { route: '#/device/{id}' },
        sortable: true,
        searchable: true,
        filter: { type: 'text', config: {} },
      },
      {
        id: 'type',
        header: 'Type',
        path: ['type'],
        type: 'text',
        config: {},
        sortable: true,
        searchable: false,
        filter: { type: 'equals', config: {} },
      },
      {
        id: 'lastUpdated',
        header: 'Last updated',
        path: ['lastUpdated'],
        type: 'date',
        config: { format: 'medium' },
        sortable: true,
        searchable: false,
      },
    ],
  };
}
