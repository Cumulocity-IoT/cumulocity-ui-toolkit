import { TestBed } from '@angular/core/testing';
import { InventoryService } from '@c8y/client';
import {
  type Column,
  type DataSourceModifier,
  type ServerSideDataResult,
} from '@c8y/ngx-components';
import { provideMock } from '~helpers/auto-mock.helper';
import { InventoryGridDatasourceService } from './inventory-grid-datasource.service';

describe('InventoryGridDatasourceService', () => {
  let service: InventoryGridDatasourceService;
  let inventory: jasmine.SpyObj<InventoryService>;

  function modifier(columns: Column[], searchText = ''): DataSourceModifier {
    return {
      columns,
      searchText,
      pagination: { pageSize: 20, currentPage: 1 },
    } as DataSourceModifier;
  }

  function queries(): string[] {
    return inventory.list.calls.allArgs().map(([f]) => (f as Record<string, string>)['query']);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [InventoryGridDatasourceService, provideMock(InventoryService)],
    });
    service = TestBed.inject(InventoryGridDatasourceService);
    inventory = TestBed.inject(InventoryService) as jasmine.SpyObj<InventoryService>;
    inventory.list.and.callFake((filter: Record<string, any>) =>
      Promise.resolve({
        data: filter.pageSize === 1 ? [] : [{ id: '1' }],
        paging: { totalPages: filter.query.includes('ge') ? 4 : 9 },
      } as never)
    );
  });

  it('embeds a parsed base query as an object, so it keeps its own precedence', () => {
    service.configure({ base: { __or: [{ type: 'a' }, { type: 'b' }] } });

    const query = service.buildQuery(
      [{ name: 'x', path: 'x', filterable: true, filterPredicate: 'v' }],
      ''
    );

    expect(query).toBe("$filter=(((type eq 'a') or (type eq 'b')) and (x eq 'v'))");
  });

  it('uses a custom column filter resolver and always ANDs it with the base', () => {
    service.configure({
      base: { __has: 'c8y_IsDevice' },
      columnFilters: (cols) =>
        cols.some((c) => c.name === 'level') ? [{ level: { __ge: 5 } }] : [],
    });

    const query = service.buildQuery([{ name: 'level' }, { name: 'other' }], '');

    expect(query).toBe('$filter=((has(c8y_IsDevice)) and (level ge 5f))');
  });

  it('sorts by the sortingConfig paths, honouring an inverted path', () => {
    service.configure({ base: { __has: 'a' } });

    const query = service.buildQuery(
      [
        {
          name: 'date',
          sortable: true,
          sortOrder: 'asc',
          sortingConfig: {
            pathSortingConfigs: [{ path: 'd.date' }, { path: 'e', sortOrderModifier: 1 }],
          },
        },
      ],
      ''
    );

    expect(query).toContain('$orderby=d.date asc,e desc');
  });

  it('returns the filtered and the total count, and skips the total without filters', async () => {
    service.configure({
      base: { __has: 'a' },
      columnFilters: (cols) =>
        cols.some((c) => c.name === 'level') ? [{ level: { __ge: 5 } }] : [],
    });

    const filtered = (await service.serverSideDataCallback(
      modifier([{ name: 'level' }])
    )) as ServerSideDataResult;

    expect(filtered.filteredSize).toBe(4);
    expect(filtered.size).toBe(9);
    expect(queries().length).toBe(3);

    inventory.list.calls.reset();
    const unfiltered = (await service.serverSideDataCallback(
      modifier([{ name: 'other' }])
    )) as ServerSideDataResult;

    expect(unfiltered.size).toBe(9);
    expect(queries().length).toBe(2);
  });

  it('rejects the request when a column filter cannot be resolved', async () => {
    service.configure({
      base: { __has: 'a' },
      columnFilters: () => {
        throw new Error('rejected');
      },
    });

    await expectAsync(
      Promise.resolve(service.serverSideDataCallback(modifier([{ name: 'x' }])))
    ).toBeRejectedWithError('rejected');
    expect(inventory.list).not.toHaveBeenCalled();
  });
});
