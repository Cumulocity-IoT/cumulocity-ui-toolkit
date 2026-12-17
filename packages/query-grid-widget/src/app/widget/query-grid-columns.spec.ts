import { Component } from '@angular/core';
import { QueriesUtil } from '@c8y/client';
import { BaseFilteringFormRendererComponent, type Column } from '@c8y/ngx-components';
import type { QueryGridColumnType } from '../api/column-type';
import type { QueryGridFilterType } from '../api/filter-type';
import { BUILTIN_COLUMN_TYPES } from '../builtins/column-types';
import { BUILTIN_FILTER_TYPES } from '../builtins/filter-types';
import { defaultConfig, type QueryGridConfig } from '../model/query-grid-config';
import { QueryRejectedError } from '../query/query-builder';
import { byId } from '../registry/query-grid-types.service';
import {
  buildBase,
  buildColumns,
  type QueryGridColumn,
  resolveFilters,
} from './query-grid-columns';

@Component({ selector: 'ps-test-cell', template: '' })
class TestCellComponent {}

describe('query grid columns', () => {
  const util = new QueriesUtil();
  const columnTypes = byId(BUILTIN_COLUMN_TYPES, BUILTIN_COLUMN_TYPES);
  const filterTypes = byId(BUILTIN_FILTER_TYPES, BUILTIN_FILTER_TYPES);

  function config(): QueryGridConfig {
    const c = defaultConfig();

    c.baseQuery = "type eq 'c8y_Pump'";
    c.columns.push({
      id: 'level',
      header: 'Level',
      path: ['c8y_Level', 'value'],
      type: 'progress',
      config: {},
      sortable: true,
      searchable: false,
      filter: { type: 'range', config: {} },
    });

    return c;
  }

  function columns(c = config()): QueryGridColumn[] {
    return buildColumns(c, columnTypes, filterTypes, TestCellComponent);
  }

  function specs(cols: QueryGridColumn[]) {
    return new Map(cols.map((col) => [col.name, col.queryGrid]));
  }

  it('builds sortable, filterable columns with the date sort path', () => {
    const cols = columns();
    const date = cols.find((c) => c.name === 'lastUpdated');
    const level = cols.find((c) => c.name === 'level');

    expect(date?.sortingConfig?.pathSortingConfigs[0].path).toBe('lastUpdated.date');
    expect(level?.filterable).toBeTrue();
    // without it the grid shows its generic text field instead of the filter type's form
    expect(level?.filteringFormRendererComponent).toBe(BaseFilteringFormRendererComponent);
    expect(level?.filteringConfig?.fields?.length).toBeGreaterThan(0);
  });

  it('resolves the filter models of the grid columns into one query', () => {
    const cols = columns();
    const grid: Column[] = cols.map((c) =>
      c.name === 'level' ? { ...c, externalFilterQuery: { min: 20 } } : c
    );
    const filters = resolveFilters(grid, specs(cols));
    const query = util.buildQuery({
      __filter: { __and: [buildBase(config()), ...filters] },
    } as never);

    expect(query).toBe("$filter=((type eq 'c8y_Pump') and (c8y_Level.value ge 20f))");
  });

  it('T4 (OWASP API8): a filter type cannot query a path outside the grid', () => {
    const evil: QueryGridFilterType = {
      id: 'evil',
      label: 'evil',
      formFields: () => [],
      toQuery: () => ({ op: 'has', path: ['c8y_IsDevice'] }),
    };
    const c = config();

    c.columns[3].filter = { type: 'evil', config: {} };
    const cols = buildColumns(
      c,
      columnTypes,
      new Map([...filterTypes, ['evil', evil]]),
      TestCellComponent
    );
    const grid = cols.map((col) => ({ ...col, externalFilterQuery: { any: 1 } }));

    expect(() => resolveFilters(grid, specs(cols))).toThrowError(QueryRejectedError);
  });

  it('T4 (OWASP API8): a stored filter model cannot widen the base query', () => {
    const cols = columns();
    const grid: Column[] = cols.map((c) =>
      c.name === 'name'
        ? { ...c, externalFilterQuery: { contains: "') or (has(c8y_IsDevice)" } }
        : c
    );
    const query = util.buildQuery({
      __filter: { __and: [buildBase(config()), ...resolveFilters(grid, specs(cols))] },
    } as never);

    expect(query).toBe(
      "$filter=((type eq 'c8y_Pump') and (name eq '*'') or (has(c8y_IsDevice)*'))"
    );
  });

  it('adds the asset scope to the base query', () => {
    const c = config();

    c.device = { id: '123' };
    c.assetScope = 'descendants';
    expect(buildBase(c)).toEqual({ __and: [{ type: 'c8y_Pump' }, { __isinhierarchyof: 123 }] });

    c.assetScope = 'children';
    expect(buildBase(c)).toEqual({ __and: [{ type: 'c8y_Pump' }, { __bygroupid: 123 }] });

    c.device = { id: '1) or (has(x' };
    expect(buildBase(c)).toEqual({ type: 'c8y_Pump' });
  });

  it('keeps a column whose type is not installed, without filter', () => {
    const c = config();

    c.columns[0].type = 'acme.missing';
    const [first] = buildColumns(
      c,
      new Map<string, QueryGridColumnType>(),
      filterTypes,
      TestCellComponent
    );

    expect(first.queryGrid.columnType).toBeUndefined();
    expect(first.filterable).toBeTrue();
  });
});
