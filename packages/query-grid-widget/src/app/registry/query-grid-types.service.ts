import { Injectable, Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  ExtensionPointForPlugins,
  fromTriggerOnce,
  getInjectedHooks,
  PluginsResolveService,
  stateToFactory,
} from '@c8y/ngx-components';
import { distinctUntilChanged, map, type Observable, shareReplay } from 'rxjs';
import { HOOK_QUERY_GRID_COLUMN_TYPE, type QueryGridColumnType } from '../api/column-type';
import { HOOK_QUERY_GRID_FILTER_TYPE, type QueryGridFilterType } from '../api/filter-type';
import { BUILTIN_COLUMN_TYPES } from '../builtins/column-types';
import { BUILTIN_FILTER_TYPES } from '../builtins/filter-types';

const BUILTIN_IDS = new Set([
  ...BUILTIN_COLUMN_TYPES.map((t) => t.id),
  ...BUILTIN_FILTER_TYPES.map((t) => t.id),
]);

/**
 * One entry per id. A plugin's type replaces a built-in one of the same id; between two
 * plugins the first registered wins.
 */
export function byId<T extends { id: string }>(types: T[], builtins: readonly T[]): Map<string, T> {
  const result = new Map<string, T>();

  for (const type of types) {
    const existing = result.get(type.id);

    if (!existing || (builtins.includes(existing) && !builtins.includes(type))) {
      result.set(type.id, type);
    }
  }

  return result;
}

/** Column types of all plugins: the built-ins plus every `hookQueryGridColumnType`. */
@Injectable({ providedIn: 'root' })
export class QueryGridColumnTypesService extends ExtensionPointForPlugins<QueryGridColumnType> {
  private readonly router = inject(Router);

  /** Column types by id. */
  readonly byId$: Observable<Map<string, QueryGridColumnType>>;

  constructor() {
    super(inject(Injector), inject(PluginsResolveService));
    this.items$ = this.setupItemsObservable();
    this.byId$ = this.items$.pipe(
      map((types) => byId(types, BUILTIN_COLUMN_TYPES)),
      shareReplay(1)
    );
  }

  get state(): Set<QueryGridColumnType> {
    return this.state$.value;
  }

  protected setupItemsObservable(): Observable<QueryGridColumnType[]> {
    return fromTriggerOnce<QueryGridColumnType>(this.router, this.refresh$, [
      BUILTIN_COLUMN_TYPES,
      getInjectedHooks(HOOK_QUERY_GRID_COLUMN_TYPE, this.injectors),
      () => this.factories,
      stateToFactory(this.state$),
    ]).pipe(distinctUntilChanged(), shareReplay(1));
  }
}

/** Filter types of all plugins: the built-ins plus every `hookQueryGridFilterType`. */
@Injectable({ providedIn: 'root' })
export class QueryGridFilterTypesService extends ExtensionPointForPlugins<QueryGridFilterType> {
  private readonly router = inject(Router);

  /** Filter types by id. */
  readonly byId$: Observable<Map<string, QueryGridFilterType>>;

  constructor() {
    super(inject(Injector), inject(PluginsResolveService));
    this.items$ = this.setupItemsObservable();
    this.byId$ = this.items$.pipe(
      map((types) => byId(types, BUILTIN_FILTER_TYPES)),
      shareReplay(1)
    );
  }

  get state(): Set<QueryGridFilterType> {
    return this.state$.value;
  }

  protected setupItemsObservable(): Observable<QueryGridFilterType[]> {
    return fromTriggerOnce<QueryGridFilterType>(this.router, this.refresh$, [
      BUILTIN_FILTER_TYPES,
      getInjectedHooks(HOOK_QUERY_GRID_FILTER_TYPE, this.injectors),
      () => this.factories,
      stateToFactory(this.state$),
    ]).pipe(distinctUntilChanged(), shareReplay(1));
  }
}

/** Whether a type ships with the widget (for the configuration's grouping). */
export function isBuiltinType(id: string): boolean {
  return BUILTIN_IDS.has(id);
}
