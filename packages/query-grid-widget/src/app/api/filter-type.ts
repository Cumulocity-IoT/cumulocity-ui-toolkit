import { InjectionToken } from '@angular/core';
import { type GenericHookOptions, type GenericHookType, hookGeneric } from '@c8y/ngx-components';
import type { FormlyFieldConfig } from '@ngx-formly/core';
import type { QueryNode } from './query-node';

/**
 * A column filter, picked per column in the widget configuration. Users fill in its form
 * in the column header; the widget turns the form's model into one server-side inventory
 * query. Register own types with {@link hookQueryGridFilterType}.
 *
 * @typeParam M The filter form's model.
 * @typeParam C The filter's settings, stored per column in the widget configuration.
 */
export interface QueryGridFilterType<
  M extends object = Record<string, unknown>,
  C extends object = Record<string, unknown>,
> {
  /** Unique id, stored in the dashboard. Prefix own types, e.g. `acme.region`. */
  id: string;
  /** Shown in the configuration's filter list (translated). */
  label: string;
  description?: string;
  /** The filter's settings form in the widget configuration (Formly fields over `config`). */
  configFields?: FormlyFieldConfig[];
  /** Settings of a new filter of this type. */
  defaultConfig?: C;
  /**
   * The form in the column header, as Formly fields over the model `M`. The grid shows the
   * active filter as chips derived from these fields, and keeps the model in the user's
   * column settings.
   */
  formFields(context: FilterContext<C>): FormlyFieldConfig[];
  /**
   * The query for a filled-in form; `null` when the model filters nothing. Use only
   * `context.path` (or `[...context.path, 'date']` for dates): other paths are rejected.
   */
  toQuery(model: M, context: FilterContext<C>): QueryNode | null;
}

export interface FilterContext<C extends object = Record<string, unknown>> {
  /** The column's property path. */
  path: string[];
  /** The filter's settings. */
  config: C;
  /** The column's display settings, e.g. to offer a badge column's values as options. */
  columnConfig: Record<string, unknown>;
}

const FILTER_TYPE_TOKEN_KEY = Symbol.for('ps.query-grid.filter-types');

type GlobalTokens = typeof globalThis & {
  [FILTER_TYPE_TOKEN_KEY]?: InjectionToken<QueryGridFilterType[]>;
};

/** Shared by every plugin of the page, see `HOOK_QUERY_GRID_COLUMN_TYPE`. */
export const HOOK_QUERY_GRID_FILTER_TYPE: InjectionToken<QueryGridFilterType[]> = ((
  globalThis as GlobalTokens
)[FILTER_TYPE_TOKEN_KEY] ??= new InjectionToken<QueryGridFilterType[]>(
  'HOOK_QUERY_GRID_FILTER_TYPE'
));

/**
 * Registers filter types for every query grid of the application.
 *
 * ```ts
 * hookQueryGridFilterType({
 *   id: 'acme.min-level',
 *   label: 'Minimum level',
 *   formFields: () => [{ key: 'min', type: 'input', props: { type: 'number', label: 'At least' } }],
 *   toQuery: (model, { path }) =>
 *     typeof model.min === 'number' ? { op: 'ge', path, value: model.min } : null,
 * });
 * ```
 */
export function hookQueryGridFilterType<
  M extends object = Record<string, unknown>,
  C extends object = Record<string, unknown>,
>(type: GenericHookType<QueryGridFilterType<M, C>>, options?: Partial<GenericHookOptions>) {
  return hookGeneric(
    type as unknown as GenericHookType<QueryGridFilterType>,
    HOOK_QUERY_GRID_FILTER_TYPE,
    options
  );
}
