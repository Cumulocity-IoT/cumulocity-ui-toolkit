import type { Type } from '@angular/core';
import { FormGroup } from '@angular/forms';
import type { QueryObjectFilterComparison } from '@c8y/client';
import { BaseFilteringFormRendererComponent, type Column } from '@c8y/ngx-components';
import type { QueryJson } from '~components/query-display/reverse-queries-util.model';
import type { QueryGridColumnType } from '../api/column-type';
import type { QueryNode } from '../api/query-node';
import type { FilterContext, QueryGridFilterType } from '../api/filter-type';
import type { QueryGridColumnConfig, QueryGridConfig } from '../model/query-grid-config';
import { parseBaseQuery } from '../model/config-validation';
import {
  AllowedPaths,
  type NodeBudget,
  QueryRejectedError,
  toQueryJson,
} from '../query/query-builder';

/** What a cell needs to know about its column; carried on the grid's column object. */
export interface QueryGridColumnSpec {
  config: QueryGridColumnConfig;
  columnType?: QueryGridColumnType;
  filterType?: QueryGridFilterType;
}

export interface QueryGridColumn extends Column {
  queryGrid: QueryGridColumnSpec;
  searchable: boolean;
}

export function filterContext(spec: QueryGridColumnSpec): FilterContext {
  return {
    path: spec.config.path,
    config: { ...(spec.filterType?.defaultConfig ?? {}), ...(spec.config.filter?.config ?? {}) },
    columnConfig: columnSettings(spec),
  };
}

export function columnSettings(spec: QueryGridColumnSpec): Record<string, unknown> {
  return { ...(spec.columnType?.defaultConfig ?? {}), ...spec.config.config };
}

/**
 * The grid's columns. A column without a known type still shows its raw value, so a
 * dashboard keeps working when a plugin that provided a type is removed.
 */
export function buildColumns(
  config: QueryGridConfig,
  columnTypes: Map<string, QueryGridColumnType>,
  filterTypes: Map<string, QueryGridFilterType>,
  cellRenderer: Type<unknown>
): QueryGridColumn[] {
  return config.columns.map((columnConfig) => {
    const columnType = columnTypes.get(columnConfig.type);
    const filterType =
      columnConfig.filter && columnType?.filterable !== false
        ? filterTypes.get(columnConfig.filter.type)
        : undefined;
    const spec: QueryGridColumnSpec = { config: columnConfig, columnType, filterType };
    const sortable = columnConfig.sortable && columnType?.sortable !== false;
    const sortPath = [...columnConfig.path, ...(columnType?.sortPathSuffix ?? [])].join('.');

    const column: QueryGridColumn = {
      name: columnConfig.id,
      header: columnConfig.header,
      path: columnConfig.path.join('.'),
      cellRendererComponent: cellRenderer,
      sortable,
      ...(sortable ? { sortingConfig: { pathSortingConfigs: [{ path: sortPath }] } } : {}),
      filterable: !!filterType,
      searchable: columnConfig.searchable && columnType?.sortable !== false,
      queryGrid: spec,
    };

    if (filterType) {
      // the grid renders only the form a column names; BaseColumn subclasses set this one
      column.filteringFormRendererComponent = BaseFilteringFormRendererComponent;
      column.filteringConfig = {
        fields: filterType.formFields(filterContext(spec)),
        formGroup: new FormGroup({}),
        // the grid keeps the form model; the query is derived from it per request
        getFilter: (model: unknown) => model,
      };
    }

    return column;
  });
}

/**
 * The base of every request: the parsed base query and, with an asset in scope, its
 * children or descendants. `null` if the base query does not parse.
 */
export function buildBase(config: QueryGridConfig): QueryObjectFilterComparison | null {
  const base = parseBaseQuery(config.baseQuery);

  if (!base) {
    return null;
  }

  const assetId = config.device?.id;

  if (config.assetScope === 'none' || !assetId || !/^\d{1,20}$/.test(assetId)) {
    return asFilter(base);
  }

  const scope: QueryJson =
    config.assetScope === 'descendants'
      ? { __isinhierarchyof: Number(assetId) }
      : { __bygroupid: Number(assetId) };

  return asFilter({ __and: [base, scope] });
}

/**
 * Resolves the columns' filter models to query objects: each through its filter type,
 * then checked against the columns' paths and the request's limits. The grid's own
 * column objects may be copies: the spec is looked up by column name.
 *
 * @throws QueryRejectedError
 */
export function resolveFilters(
  columns: Column[],
  specs: Map<string, QueryGridColumnSpec>
): QueryObjectFilterComparison[] {
  const allowed = new AllowedPaths([...specs.values()].map((s) => s.config.path));
  const budget: NodeBudget = { used: 0 };
  const filters: QueryObjectFilterComparison[] = [];

  for (const column of columns) {
    const spec = specs.get(column.name);
    const model: unknown = column.externalFilterQuery;

    if (!spec?.filterType || !model || typeof model !== 'object') {
      continue;
    }

    let node: QueryNode | null;

    try {
      node = spec.filterType.toQuery(model as Record<string, unknown>, filterContext(spec));
    } catch (e) {
      throw new QueryRejectedError(
        `The filter of column "${spec.config.header}" failed: ${(e as Error)?.message ?? e}`
      );
    }

    if (node) {
      filters.push(asFilter(toQueryJson(node, allowed, budget)));
    }
  }

  return filters;
}

/**
 * The shared query parser's `QueryJson` and the Web SDK's filter type describe the same
 * `QueriesUtil` input; the SDK type is narrower about nested arrays.
 */
function asFilter(json: QueryJson): QueryObjectFilterComparison {
  // The compiler needs this cast; type-aware ESLint resolves `QueryJson` differently and
  // would remove it as unnecessary.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
  return json as QueryObjectFilterComparison;
}
