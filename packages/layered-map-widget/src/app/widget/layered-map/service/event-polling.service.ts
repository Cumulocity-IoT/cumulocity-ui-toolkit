import { inject, Injectable } from '@angular/core';
import { EventService } from '@c8y/client';
import type { Observable } from 'rxjs';
import { normalizeQueryFilter } from '~components/_formly-fields/query-forms/formly-query-blocks';
import {
  isQueryLayerConfig,
  type MyLayer,
  type PollingDelta,
  type QueryLayerConfig,
} from '../layered-map-widget.model';
import { SourceIdPollingService, type SourceNames } from './source-id-polling.service';

const FETCH_INTERVAL = 5000;
const PAGE_SIZE = 100;

@Injectable()
export class EventPollingService extends SourceIdPollingService {
  private event = inject(EventService);

  /** The source ids (with their names) of all events matching the layer query. */
  protected async fetchMatchingSourceIds(config: QueryLayerConfig): Promise<SourceNames> {
    const result: SourceNames = new Map();
    const filter = {
      withTotalPages: true,
      pageSize: PAGE_SIZE,
      ...normalizeQueryFilter(config.filter),
    };

    let res = await this.event.list(filter);

    while (res.data.length) {
      res.data.forEach((event) =>
        result.set(
          event.source.id,
          typeof event.source.name === 'string' ? event.source.name : undefined
        )
      );

      if (!res.paging?.nextPage) {
        break;
      }

      res = await res.paging.next();
    }

    return result;
  }

  createPolling$(layer: MyLayer, interval = FETCH_INTERVAL): Observable<PollingDelta> {
    if (!isQueryLayerConfig(layer.config) || layer.config.type !== 'Event') {
      throw new Error('Layer is not event layer!');
    }

    return this.createPollingFor(layer, interval);
  }
}
