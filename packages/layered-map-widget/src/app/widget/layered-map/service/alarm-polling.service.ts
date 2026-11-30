import { inject, Injectable } from '@angular/core';
import { AlarmService } from '@c8y/client';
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
export class AlarmPollingService extends SourceIdPollingService {
  private alarm = inject(AlarmService);

  /** The source ids (with their names) of all alarms matching the layer query. */
  protected async fetchMatchingSourceIds(config: QueryLayerConfig): Promise<SourceNames> {
    const result: SourceNames = new Map();
    const filter = {
      withTotalPages: true,
      pageSize: PAGE_SIZE,
      ...normalizeQueryFilter(config.filter),
    };

    let res = await this.alarm.list(filter);

    while (res.data.length) {
      res.data.forEach((alarm) =>
        result.set(
          alarm.source.id,
          typeof alarm.source.name === 'string' ? alarm.source.name : undefined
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
    if (!isQueryLayerConfig(layer.config) || layer.config.type !== 'Alarm') {
      throw new Error('Layer is not alarm layer!');
    }

    return this.createPollingFor(layer, interval);
  }
}
