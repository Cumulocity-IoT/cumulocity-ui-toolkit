import { inject } from '@angular/core';
import { type IManagedObject, InventoryService } from '@c8y/client';
import { isEmpty } from 'lodash';
import { EMPTY, from, type Observable, timer } from 'rxjs';
import { catchError, exhaustMap, filter } from 'rxjs/operators';
import type { MyLayer, PollingDelta, QueryLayerConfig } from '../layered-map-widget.model';

/** The sources of the matching alarms or events: id → the source's name, as the alarm or event carries it. */
export type SourceNames = Map<string, string | undefined>;

/** Inventory page size used when resolving source ids to managed objects. */
const PAGE_SIZE = 100;

/**
 * Shared polling behaviour for layers whose members are derived from the *sources*
 * of some other collection (alarms, events).
 *
 * `AlarmPollingService` and `EventPollingService` were byte-identical apart from
 * the collection they query, so only {@link fetchMatchingSourceIds} differs.
 */
export abstract class SourceIdPollingService {
  protected inventory = inject(InventoryService);

  /**
   * Returns the ids of the managed objects that currently match the layer query.
   * Implemented per collection (alarms, events).
   */
  protected abstract fetchMatchingSourceIds(config: QueryLayerConfig): Promise<SourceNames>;

  /** Emits only when the layer membership or a member's name changed. */
  protected createPollingFor(layer: MyLayer, interval: number): Observable<PollingDelta> {
    return timer(interval, interval).pipe(
      // Catching inside the projection keeps the outer timer alive: a failed
      // request skips this tick instead of terminating the polling for good.
      exhaustMap(() => from(this.checkForUpdates(layer)).pipe(catchError(() => EMPTY))),
      filter((delta) => delta.add.length > 0 || delta.remove.length > 0 || delta.renamed.length > 0)
    );
  }

  /** Diffs the freshly matched source ids against the layer's current members. */
  protected async toPollingDelta(sources: SourceNames, layer: MyLayer): Promise<PollingDelta> {
    const delta: PollingDelta = { add: [], remove: [], renamed: [] };

    const idsToAdd = [...sources.keys()].filter((source) => !layer.devices.includes(source));

    if (!isEmpty(idsToAdd)) {
      delta.add.push(...(await this.resolveManagedObjects(idsToAdd)));
    }

    layer.devices.filter((id) => !sources.has(id)).forEach((id) => delta.remove.push(id));

    // An alarm or event carries its source's name: a renamed member costs no inventory request.
    for (const [id, name] of sources) {
      if (name !== undefined && layer.devices.includes(id) && layer.names.get(id) !== name) {
        delta.renamed.push({ id, name });
      }
    }

    return delta;
  }

  /** Resolves ids to positioned managed objects, paging when necessary. */
  protected async resolveManagedObjects(ids: string[]): Promise<IManagedObject[]> {
    const filterOptions = {
      ids: ids.toString(),
      fragmentType: 'c8y_Position',
      withChildren: false,
      pageSize: PAGE_SIZE,
    };

    if (ids.length <= PAGE_SIZE) {
      return this.inventory
        .list({ ...filterOptions, withTotalPages: false })
        .then((res) => res.data);
    }

    const mos: IManagedObject[] = [];
    let res = await this.inventory.list({ ...filterOptions, withTotalPages: true });

    while (res.data.length) {
      mos.push(...res.data);

      if (!res.paging?.nextPage) {
        break;
      }

      res = await res.paging.next();
    }

    return mos;
  }

  private checkForUpdates(layer: MyLayer): Promise<PollingDelta> {
    return this.fetchMatchingSourceIds(layer.config).then((sources) =>
      this.toPollingDelta(sources, layer)
    );
  }
}
