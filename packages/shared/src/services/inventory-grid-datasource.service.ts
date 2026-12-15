import { Injectable, inject } from '@angular/core';
import {
  type IManagedObject,
  type IResultList,
  InventoryService,
  QueriesUtil,
  type QueryObject,
  type QueryObjectFilterComparison,
} from '@c8y/client';
import {
  type Column,
  type DataSourceModifier,
  type Pagination,
  type ServerSideDataCallback,
  type ServerSideDataResult,
} from '@c8y/ngx-components';

/** A column that takes part in the grid's free-text search (`[showSearch]`). */
export interface SearchableColumn extends Column {
  searchable: boolean;
}

/** Whether a column takes part in the grid's free-text search. */
export function isSearchableColumn(col: Column): col is SearchableColumn {
  return Object.hasOwn(col, 'searchable') && (col as SearchableColumn).searchable === true;
}

/**
 * Prepares a raw filter expression for `QueriesUtil`'s `__useFilterQueryString`
 * operator, which only keeps what is inside the outermost parentheses. A bare
 * expression such as `type eq 'x'` would otherwise be dropped entirely, and one
 * like `(a) and has(b)` would be cut to `a) and has(b`. Full `$filter=(…)`
 * strings are passed through unchanged.
 */
export function toFilterQueryString(rawQuery: string): string {
  const trimmed = (rawQuery ?? '').trim();

  return trimmed.startsWith('$filter=') ? trimmed : `(${trimmed})`;
}

/**
 * Turns the filter state of the grid's columns into query objects, ANDed with the base.
 * Called once per request with all columns, so limits can apply to the request as a whole.
 * Throwing rejects the request: the grid then shows no rows instead of a result that
 * ignores a filter.
 */
export type ColumnFilterResolver = (columns: Column[]) => QueryObjectFilterComparison[];

export interface InventoryGridDatasourceOptions {
  /**
   * The base filter: every request is `base AND column filters AND search`, so no
   * filter can widen the result beyond it. Either a query object (preferred: it cannot
   * change the precedence of what is ANDed to it, e.g. a stored query parsed with
   * `ReverseQueriesUtil`) or a raw filter string.
   */
  base: QueryObjectFilterComparison | string;
  /** Maps a column's filter state to query objects; {@link defaultColumnFilters} if omitted. */
  columnFilters?: ColumnFilterResolver;
  /** Extra parameters for every page request, e.g. `{ withParents: true }`. */
  listParams?: Record<string, unknown>;
}

/**
 * The column filters `c8y-data-grid` produces on its own: the header's text predicate as
 * a path equality, and a custom filtering form's model resolved via
 * `filteringConfig.getFilter()`.
 */
export const defaultColumnFilters: ColumnFilterResolver = (columns) => {
  const filters: QueryObjectFilterComparison[] = [];

  for (const column of columns) {
    if (!column.filterable) {
      continue;
    }

    if (typeof column.filterPredicate === 'string' && column.path) {
      filters.push({ [column.path]: column.filterPredicate });
    }

    if (column.externalFilterQuery && column.filteringConfig) {
      const filter = column.filteringConfig.getFilter(column.externalFilterQuery) as
        | QueryObjectFilterComparison
        | undefined;

      if (filter && Object.keys(filter).length > 0) {
        filters.push(filter);
      }
    }
  }

  return filters;
};

/**
 * Server-side data source for a `c8y-data-grid` over the inventory: one query per page,
 * combining a base filter, the column filters, a free-text search across the columns
 * marked `searchable: true`, and the sort order (`sortingConfig` paths, else `path`).
 * The page, the filtered count and the total count are requested in parallel.
 *
 * Provide it at component level, so each grid instance gets its own copy, then call
 * {@link configure} and bind {@link serverSideDataCallback}.
 */
@Injectable()
export class InventoryGridDatasourceService {
  private readonly inventoryService = inject(InventoryService);
  private readonly queriesUtil = new QueriesUtil();

  private options: InventoryGridDatasourceOptions = { base: '' };

  /** Bound callback handed directly to `<c8y-data-grid [serverSideDataCallback]>`. */
  readonly serverSideDataCallback: ServerSideDataCallback = this.onDataSourceModifier.bind(this);

  configure(options: InventoryGridDatasourceOptions): void {
    this.options = options;
  }

  /**
   * The full inventory `query` parameter for the given grid state; `withFilters: false`
   * gives the base query alone (for the total count).
   */
  buildQuery(columns: Column[], searchText: string, withFilters = true): string {
    const filterParts: QueryObjectFilterComparison[] = [this.baseFilter()];

    if (withFilters) {
      const resolve = this.options.columnFilters ?? defaultColumnFilters;

      filterParts.push(...resolve(columns));

      const searchFilter = this.buildSearchFilter(columns, searchText);

      if (searchFilter) {
        filterParts.push(searchFilter);
      }
    }

    const filter: QueryObjectFilterComparison =
      filterParts.length === 1 ? filterParts[0] : { __and: filterParts };

    const orderby = withFilters ? this.buildOrderBy(columns) : [];
    const queryObject: QueryObject = orderby.length
      ? { __filter: filter, __orderby: orderby }
      : { __filter: filter };

    return this.queriesUtil.buildQuery(queryObject);
  }

  private async onDataSourceModifier(modifier: DataSourceModifier): Promise<ServerSideDataResult> {
    const { columns, pagination, searchText } = modifier;

    const filterQuery = this.buildQuery(columns, searchText);
    const totalQuery = this.buildQuery([], '', false);

    const [page, filteredSize, size] = await Promise.all([
      this.fetchPage(filterQuery, pagination),
      this.fetchCount(filterQuery),
      filterQuery === totalQuery ? null : this.fetchCount(totalQuery),
    ]);

    return { size: size ?? filteredSize, filteredSize, ...page };
  }

  private baseFilter(): QueryObjectFilterComparison {
    const { base } = this.options;

    return typeof base === 'string' ? { __useFilterQueryString: toFilterQueryString(base) } : base;
  }

  /**
   * An `__or` filter that matches `searchText` (as a case-insensitive glob) against every
   * column marked `searchable: true`; `null` without text or searchable columns.
   */
  private buildSearchFilter(
    columns: Column[],
    searchText: string
  ): QueryObjectFilterComparison | null {
    if (!searchText) {
      return null;
    }

    const searchable = columns.filter(
      (c): c is SearchableColumn & { path: string } => isSearchableColumn(c) && !!c.path
    );

    if (!searchable.length) {
      return null;
    }

    const text = `*${searchText}*`;

    return { __or: searchable.map((c) => ({ __eq: { [c.path]: text } })) };
  }

  private buildOrderBy(columns: Column[]): Record<string, 1 | -1>[] {
    const orderby: Record<string, 1 | -1>[] = [];

    for (const column of columns) {
      if (!column.sortOrder) {
        continue;
      }

      const direction = column.sortOrder === 'asc' ? 1 : -1;
      const configs = column.sortingConfig?.pathSortingConfigs;

      if (configs?.length) {
        for (const { path, sortOrderModifier } of configs) {
          // SortOrderModifier.Invert === 1 (a const enum: compared by value)
          orderby.push({
            [path]: Number(sortOrderModifier) === 1 ? -direction : direction,
          } as Record<string, 1 | -1>);
        }
      } else if (column.path) {
        orderby.push({ [column.path]: direction });
      }
    }

    return orderby;
  }

  private fetchPage(query: string, pagination: Pagination): Promise<IResultList<IManagedObject>> {
    return this.inventoryService.list({
      ...this.options.listParams,
      query,
      pageSize: pagination.pageSize,
      currentPage: pagination.currentPage,
      withTotalPages: false,
    });
  }

  /** With a page size of 1, the number of pages is the number of matching objects. */
  private fetchCount(query: string): Promise<number> {
    return this.inventoryService
      .list({ query, pageSize: 1, currentPage: 1, withTotalPages: true })
      .then((r) => r.paging?.totalPages ?? 0);
  }
}
