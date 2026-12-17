import {
  ChangeDetectionStrategy,
  Component,
  Input,
  type OnInit,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormGroup, FormsModule } from '@angular/forms';
import type { IManagedObject } from '@c8y/client';
import { BottomDrawerService, CoreModule } from '@c8y/ngx-components';
import {
  AssetPropertySelectorDrawerComponent,
  type AssetPropertyType,
} from '@c8y/ngx-components/asset-properties';
import { WidgetConfigService } from '@c8y/ngx-components/context-dashboard';
import { gettext } from '@c8y/ngx-components/gettext';
import { type FormlyFieldConfig, FormlyModule } from '@ngx-formly/core';
import { TranslateService } from '@ngx-translate/core';
import { cloneDeep } from 'lodash';
import { QueryBuilderFormComponent } from '~components/_formly-fields/query-forms/query-builder-form.component';
import type { QueryGridColumnType } from '../api/column-type';
import type { QueryGridFilterType } from '../api/filter-type';
import { validateConfig } from '../model/config-validation';
import {
  CONFIG_VERSION,
  defaultConfig,
  LIMITS,
  PAGE_SIZES,
  type QueryGridColumnConfig,
  type QueryGridConfig,
} from '../model/query-grid-config';
import {
  QueryGridColumnTypesService,
  QueryGridFilterTypesService,
} from '../registry/query-grid-types.service';
import { labelArrayFields } from './settings-fields';

interface SettingsForm {
  /** Type id and column id the form was built for. */
  key: string;
  form: FormGroup;
  fields: FormlyFieldConfig[];
}

/**
 * The widget configuration: the base query (with the shared query builder), the page and
 * refresh settings, and per column its property, display type, sorting, search and filter,
 * each type with its own settings form.
 */
@Component({
  selector: 'ps-query-grid-config',
  standalone: true,
  imports: [CoreModule, FormsModule, FormlyModule, QueryBuilderFormComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './query-grid-config.component.html',
  styleUrl: './query-grid-config.component.less',
})
export class QueryGridConfigComponent implements OnInit {
  /** Set by the dashboard; edited in place, the dashboard saves the object it handed in. */
  @Input() config!: QueryGridConfig;

  private readonly bottomDrawer = inject(BottomDrawerService);
  private readonly translate = inject(TranslateService);
  private readonly widgetConfigService = inject(WidgetConfigService, { optional: true });

  readonly columnTypes = toSignal(inject(QueryGridColumnTypesService).byId$, {
    initialValue: new Map<string, QueryGridColumnType>(),
  });

  readonly filterTypes = toSignal(inject(QueryGridFilterTypesService).byId$, {
    initialValue: new Map<string, QueryGridFilterType>(),
  });

  readonly errors = signal<string[]>([]);
  readonly limits = LIMITS;
  readonly pageSizes = PAGE_SIZES;

  /** Two-way model of the shared query builder: `{ query: '<base query>' }`. */
  baseFilter: Record<string, unknown> = {};

  /** Which column's settings are expanded. */
  expanded: string | null = null;

  private readonly settingsForms = new Map<string, SettingsForm>();

  readonly scopeOptions = [
    { value: 'none', label: gettext('Ignore the asset') },
    { value: 'children', label: gettext('Direct children of the asset') },
    { value: 'descendants', label: gettext('All descendants of the asset') },
  ];

  ngOnInit(): void {
    const defaults = defaultConfig();

    // a new widget starts with a usable list; existing settings stay as they are
    if (!this.config.columns?.length) {
      Object.assign(this.config, { ...defaults, ...this.config, columns: defaults.columns });
    }
    this.config.configVersion = CONFIG_VERSION;
    this.config.baseQuery ??= defaults.baseQuery;
    this.config.assetScope ??= defaults.assetScope;
    this.config.pageSize = nearestPageSize(this.config.pageSize ?? defaults.pageSize);
    this.config.refreshInterval ??= defaults.refreshInterval;
    this.config.showSearch ??= defaults.showSearch;
    this.baseFilter = { query: this.config.baseQuery };

    this.widgetConfigService?.addOnBeforeSave((config) => this.check(config as QueryGridConfig));
  }

  onBaseFilterChange(filter: Record<string, unknown>): void {
    this.baseFilter = filter;
    this.config.baseQuery = typeof filter['query'] === 'string' ? filter['query'] : '';
  }

  /** Blocks saving a configuration the view would reject. */
  check(config: QueryGridConfig = this.config): boolean {
    const { errors } = validateConfig(config);

    this.errors.set(errors);

    return errors.length === 0;
  }

  // ── columns ───────────────────────────────────────────────────────────────

  columnTypeList(): QueryGridColumnType[] {
    return [...this.columnTypes().values()];
  }

  filterTypeList(): QueryGridFilterType[] {
    return [...this.filterTypes().values()];
  }

  columnType(column: QueryGridColumnConfig): QueryGridColumnType | undefined {
    return this.columnTypes().get(column.type);
  }

  filterType(column: QueryGridColumnConfig): QueryGridFilterType | undefined {
    return column.filter ? this.filterTypes().get(column.filter.type) : undefined;
  }

  pathText(column: QueryGridColumnConfig): string {
    return column.path.join('.');
  }

  setPathText(column: QueryGridColumnConfig, text: string): void {
    column.path = text
      .split('.')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  addColumn(): void {
    const id = this.uniqueId('column');

    this.config.columns.push({
      id,
      header: '',
      path: [],
      type: 'text',
      config: {},
      sortable: true,
      searchable: false,
      filter: { type: 'text', config: {} },
    });
    this.expanded = id;
  }

  /** Adds a column per property picked in the platform's property selector. */
  async addFromProperties(): Promise<void> {
    const drawer = this.bottomDrawer.openDrawer(AssetPropertySelectorDrawerComponent, {
      disableClickOutside: true,
      initialState: {
        allowChangingContext: true,
        hideSelection: false,
        contextAsset: this.config.device as IManagedObject | undefined,
        config: {
          selectMode: 'multi',
          expansionMode: 'collapsedByDefault',
          showValue: true,
          showKey: true,
          emptyStateContent: 'default-properties',
          allowAddingCustomProperties: true,
        },
      },
    });

    let properties: AssetPropertyType[];

    try {
      properties = await drawer.instance.result;
    } catch {
      return; // closed without selection
    }

    for (const property of properties.slice(0, LIMITS.columns - this.config.columns.length)) {
      this.config.columns.push(this.columnFromProperty(property));
    }
  }

  columnFromProperty(property: AssetPropertyType): QueryGridColumnConfig {
    const keyPath = (property as { keyPath?: string[] }).keyPath;
    const path = keyPath?.length ? [...keyPath] : [property.name];
    const header = property.displayedLabel || property.label || property.name;
    const id = this.uniqueId(path.join('_').replace(/[^A-Za-z0-9_-]/g, '_') || 'column');

    if (property.computed) {
      return {
        id,
        header,
        path: [id],
        type: 'computed',
        config: { property: property.name, propertyConfig: property['config'] ?? {} },
        sortable: false,
        searchable: false,
      };
    }

    // the property library describes a property as `{ properties: { <name>: { type, format } } }`
    const schemaType = (
      property.c8y_JsonSchema as
        | { properties?: Record<string, { type?: string; format?: string }> }
        | undefined
    )?.properties?.[property.name];
    const type =
      path[0] === 'lastUpdated' || path[0] === 'creationTime' || schemaType?.format === 'date-time'
        ? 'date'
        : schemaType?.type === 'number' || schemaType?.type === 'integer'
          ? 'number'
          : path[0] === 'name'
            ? 'link'
            : 'text';
    const columnType = this.columnTypes().get(type);

    return {
      id,
      header,
      path,
      type,
      config: cloneDeep(columnType?.defaultConfig ?? {}),
      sortable: columnType?.sortable !== false,
      searchable: type === 'text' || type === 'link',
      ...(columnType?.defaultFilterType
        ? { filter: { type: columnType.defaultFilterType, config: {} } }
        : {}),
    };
  }

  removeColumn(index: number): void {
    const [removed] = this.config.columns.splice(index, 1);

    this.settingsForms.delete(`column:${removed.id}`);
    this.settingsForms.delete(`filter:${removed.id}`);
  }

  moveColumn(index: number, delta: -1 | 1): void {
    const target = index + delta;

    if (target < 0 || target >= this.config.columns.length) {
      return;
    }

    const columns = this.config.columns;

    [columns[index], columns[target]] = [columns[target], columns[index]];
  }

  toggle(column: QueryGridColumnConfig): void {
    this.expanded = this.expanded === column.id ? null : column.id;
  }

  onTypeChange(column: QueryGridColumnConfig, typeId: string): void {
    const type = this.columnTypes().get(typeId);

    column.type = typeId;
    column.config = cloneDeep(type?.defaultConfig ?? {});

    if (type?.sortable === false) {
      column.sortable = false;
    }

    if (type?.filterable === false) {
      delete column.filter;
    } else if (type?.defaultFilterType && !column.filter) {
      column.filter = { type: type.defaultFilterType, config: {} };
    }
  }

  onFilterTypeChange(column: QueryGridColumnConfig, typeId: string): void {
    if (!typeId) {
      delete column.filter;

      return;
    }

    const type = this.filterTypes().get(typeId);

    column.filter = {
      type: typeId,
      config: cloneDeep(type?.defaultConfig ?? {}),
    };
  }

  /** The Formly form of a column type's settings, kept per column and type. */
  columnSettingsForm(column: QueryGridColumnConfig): SettingsForm | null {
    const type = this.columnType(column);

    return this.settingsForm(`column:${column.id}`, column.type, type?.configFields);
  }

  filterSettingsForm(column: QueryGridColumnConfig): SettingsForm | null {
    const type = this.filterType(column);

    return column.filter
      ? this.settingsForm(`filter:${column.id}`, column.filter.type, type?.configFields)
      : null;
  }

  private settingsForm(
    slot: string,
    typeId: string,
    fields: FormlyFieldConfig[] | undefined
  ): SettingsForm | null {
    if (!fields?.length) {
      return null;
    }

    const existing = this.settingsForms.get(slot);

    if (existing?.key === typeId) {
      return existing;
    }

    // Formly mutates field configs: each form gets its own copy
    const form: SettingsForm = {
      key: typeId,
      form: new FormGroup({}),
      fields: labelArrayFields(cloneDeep(fields), (text) => String(this.translate.instant(text))),
    };

    this.settingsForms.set(slot, form);

    return form;
  }

  private uniqueId(base: string): string {
    const ids = new Set(this.config.columns.map((c) => c.id));
    const stem = base.slice(0, 56);
    let id = stem;
    let n = 2;

    while (ids.has(id)) {
      id = `${stem}-${n++}`;
    }

    return id;
  }
}

/** The page size the data grid offers that is closest to a stored one (e.g. 10 → 25). */
export function nearestPageSize(size: number): number {
  return PAGE_SIZES.reduce((best, s) => (Math.abs(s - size) < Math.abs(best - size) ? s : best));
}
