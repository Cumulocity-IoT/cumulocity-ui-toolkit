import { type Injector, InjectionToken } from '@angular/core';
import type { IManagedObject } from '@c8y/client';
import { type GenericHookOptions, type GenericHookType, hookGeneric } from '@c8y/ngx-components';
import type { FormlyFieldConfig } from '@ngx-formly/core';
import type { Observable } from 'rxjs';
import type { DisplayModel } from './display-model';

/**
 * A way to show a property in a query grid column, picked per column in the widget
 * configuration ("Display as"). Register own types with {@link hookQueryGridColumnType}.
 *
 * @typeParam C The type's settings, stored per column in the widget configuration.
 */
export interface QueryGridColumnType<C extends object = Record<string, unknown>> {
  /** Unique id, stored in the dashboard. Prefix own types, e.g. `acme.health`. */
  id: string;
  /** Shown in the configuration's "Display as" list (translated). */
  label: string;
  description?: string;
  /**
   * The type's settings form in the widget configuration, as Formly fields over the
   * column's `config` object. The SDK's field types (`input`, `select`, `checkbox`,
   * `switch`, `textarea`, `array`, …) are available.
   */
  configFields?: FormlyFieldConfig[];
  /** Settings of a new column of this type. */
  defaultConfig?: C;
  /**
   * Whether the column can be sorted on the server (`$orderby` on its property path).
   * Default `true`; set `false` for values that are not stored on the managed object.
   */
  sortable?: boolean;
  /** Appended to the property path for sorting, e.g. `['date']` for date properties. */
  sortPathSuffix?: string[];
  /** Whether a column filter can be configured. Default `true`. */
  filterable?: boolean;
  /** Filter type preselected for a new column of this type. */
  defaultFilterType?: string;
  /**
   * Turns the cell's value into what is shown. May return a promise or an observable for
   * values that are computed or loaded (display only: they cannot be filtered or sorted).
   */
  toDisplay(
    value: unknown,
    context: CellContext<C>
  ): DisplayModel | null | Promise<DisplayModel | null> | Observable<DisplayModel | null>;
}

export interface CellContext<C extends object = Record<string, unknown>> {
  /** The row's managed object. */
  row: IManagedObject;
  /** The column's settings. */
  config: C;
  /** The property path of the column, e.g. `['c8y_Battery', 'level']`. */
  path: string[];
  /** For types that need services, e.g. `injector.get(InventoryService)`. */
  injector: Injector;
  /**
   * Renders a text template (`{path|formatter:argument}`) against the row with the user's
   * locale. `encodeValues` percent-encodes every value, for routes.
   */
  renderTemplate: (template: string, options?: { encodeValues?: boolean }) => string;
}

/**
 * Shared by every plugin of the page: the shell creates one injector per plugin, and a
 * token created per bundle would not match the one the query grid looks up.
 */
const COLUMN_TYPE_TOKEN_KEY = Symbol.for('ps.query-grid.column-types');

type GlobalTokens = typeof globalThis & {
  [COLUMN_TYPE_TOKEN_KEY]?: InjectionToken<QueryGridColumnType[]>;
};

export const HOOK_QUERY_GRID_COLUMN_TYPE: InjectionToken<QueryGridColumnType[]> = ((
  globalThis as GlobalTokens
)[COLUMN_TYPE_TOKEN_KEY] ??= new InjectionToken<QueryGridColumnType[]>(
  'HOOK_QUERY_GRID_COLUMN_TYPE'
));

/**
 * Registers column types for every query grid of the application.
 *
 * ```ts
 * export const MyPluginProviders = [
 *   hookQueryGridColumnType({
 *     id: 'acme.health',
 *     label: 'Health',
 *     toDisplay: (value) => ({ kind: 'badge', label: String(value), tone: 'info' }),
 *   }),
 * ];
 * ```
 */
export function hookQueryGridColumnType<C extends object = Record<string, unknown>>(
  type: GenericHookType<QueryGridColumnType<C>>,
  options?: Partial<GenericHookOptions>
) {
  return hookGeneric(
    type as GenericHookType<QueryGridColumnType>,
    HOOK_QUERY_GRID_COLUMN_TYPE,
    options
  );
}
