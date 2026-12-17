import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EventEmitter,
  type OnInit,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  CoreModule,
  DashboardChildComponent,
  DATA_GRID_CONFIGURATION_CONTEXT_PROVIDER,
  DATA_GRID_CONFIGURATION_STRATEGY,
  type DataSourceModifier,
  type DisplayOptions,
  type GridConfigContext,
  type GridConfigContextProvider,
  type Pagination,
  type ServerSideDataResult,
  UserPreferencesConfigurationStrategy,
} from '@c8y/ngx-components';
import { timer } from 'rxjs';
import { InventoryGridDatasourceService } from '~services/inventory-grid-datasource.service';
import { validateConfig } from '../model/config-validation';
import type { QueryGridConfig } from '../model/query-grid-config';
import { QueryRejectedError } from '../query/query-builder';
import {
  QueryGridColumnTypesService,
  QueryGridFilterTypesService,
} from '../registry/query-grid-types.service';
import { QueryGridCellComponent } from './query-grid-cell.component';
import {
  buildBase,
  buildColumns,
  type QueryGridColumnSpec,
  resolveFilters,
} from './query-grid-columns';

/**
 * The query grid: devices and assets from one inventory query in a `c8y-data-grid`, with
 * server-side filtering, sorting and paging, per-user column settings, and the row
 * actions other plugins add to data grids.
 */
@Component({
  selector: 'ps-query-grid-widget',
  standalone: true,
  imports: [CoreModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    InventoryGridDatasourceService,
    { provide: DATA_GRID_CONFIGURATION_STRATEGY, useClass: UserPreferencesConfigurationStrategy },
    {
      provide: DATA_GRID_CONFIGURATION_CONTEXT_PROVIDER,
      useExisting: forwardRef(() => QueryGridWidgetComponent),
    },
  ],
  template: `
    @if (validation().errors.length) {
      <div class="alert alert-warning m-8" role="alert" data-cy="query-grid--config-errors">
        <p class="m-b-4">
          <strong>{{
            'This widget cannot show its list. Fix its configuration:' | translate
          }}</strong>
        </p>
        <ul class="m-b-0">
          @for (error of validation().errors; track $index) {
            <li>{{ error }}</li>
          }
        </ul>
      </div>
    } @else if (columns(); as columns) {
      @if (queryError(); as error) {
        <div class="alert alert-danger m-8" role="alert" data-cy="query-grid--query-error">
          {{ error }}
        </div>
      }
      <c8y-data-grid
        class="ps-query-grid"
        [columns]="columns"
        [pagination]="pagination()"
        [serverSideDataCallback]="serverSideDataCallback"
        [showSearch]="validation().config?.showSearch ?? false"
        [displayOptions]="displayOptions"
        [configureColumnsEnabled]="true"
        [refresh]="refresh"
        data-cy="query-grid--grid"
      ></c8y-data-grid>
    } @else {
      <c8y-loading></c8y-loading>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
    }
    .ps-query-grid {
      flex: 1 1 auto;
      min-height: 0;
    }
  `,
})
export class QueryGridWidgetComponent implements OnInit, GridConfigContextProvider {
  /** Set by the dashboard. */
  readonly config = input<QueryGridConfig>();

  private readonly datasource = inject(InventoryGridDatasourceService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dashboardChild = inject(DashboardChildComponent, { optional: true });
  private readonly columnTypes = toSignal(inject(QueryGridColumnTypesService).byId$);
  private readonly filterTypes = toSignal(inject(QueryGridFilterTypesService).byId$);

  /** The stored configuration is checked like untrusted input: it can be written via the API. */
  readonly validation = computed(() => validateConfig(this.config()));

  readonly columns = computed(() => {
    const config = this.validation().config;
    const columnTypes = this.columnTypes();
    const filterTypes = this.filterTypes();

    if (!config || !columnTypes || !filterTypes) {
      return null;
    }

    return buildColumns(config, columnTypes, filterTypes, QueryGridCellComponent);
  });

  readonly pagination = computed<Pagination>(() => ({
    pageSize: this.validation().config?.pageSize ?? 25,
    currentPage: 1,
  }));

  readonly queryError = signal<string | null>(null);
  readonly refresh = new EventEmitter<void>();

  readonly displayOptions: DisplayOptions = {
    striped: true,
    bordered: false,
    gridHeader: true,
    filter: true,
    hover: true,
  };

  private specs = new Map<string, QueryGridColumnSpec>();

  constructor() {
    effect(() => {
      const config = this.validation().config;
      const columns = this.columns();

      if (!config || !columns) {
        return;
      }

      this.specs = new Map(columns.map((c) => [c.name, c.queryGrid]));
      const base = buildBase(config);

      this.datasource.configure({
        // validateConfig only lets parseable base queries through
        base: base ?? { __has: 'ps_QueryGridInvalidBase' },
        columnFilters: (gridColumns) => resolveFilters(gridColumns, this.specs),
      });
    });
  }

  ngOnInit(): void {
    const seconds = this.validation().config?.refreshInterval ?? 0;

    if (seconds > 0) {
      timer(seconds * 1000, seconds * 1000)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.refresh.emit());
    }
  }

  /** Bound for `[serverSideDataCallback]`; columns the grid does not know are left out. */
  readonly serverSideDataCallback = async (
    modifier: DataSourceModifier
  ): Promise<ServerSideDataResult> => {
    const columns = modifier.columns.filter((c) => this.specs.has(c.name));

    try {
      const result = (await this.datasource.serverSideDataCallback({
        ...modifier,
        columns,
      })) as ServerSideDataResult;

      this.queryError.set(null);

      return result;
    } catch (e) {
      if (!(e instanceof QueryRejectedError)) {
        throw e;
      }

      this.queryError.set(e.message);

      return { data: [], paging: {} as never, res: undefined as never, size: 0, filteredSize: 0 };
    }
  };

  /** Per user and widget: the user's column order, visibility, sorting and filters. */
  getGridConfigContext(): GridConfigContext {
    const widgetId = (this.dashboardChild?.data as { id?: string } | undefined)?.id ?? 'default';

    return { key: `ps-query-grid-${widgetId}` };
  }
}
