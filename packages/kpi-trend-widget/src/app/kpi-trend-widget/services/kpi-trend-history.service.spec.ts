import { TestBed } from '@angular/core/testing';
import { InventoryService, MeasurementService } from '@c8y/client';
import { MeasurementRealtimeService } from '@c8y/ngx-components';
import { Subject } from 'rxjs';
import type { KpiTrendDataState } from '../models/kpi-trend.model';
import { KpiTrendHistoryService } from './kpi-trend-history.service';

/** A promise the test resolves by hand. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));

  return { promise, resolve };
}

describe('KpiTrendHistoryService', () => {
  let detail: ReturnType<typeof deferred<unknown>>;
  let series: ReturnType<typeof deferred<unknown>>;
  let ticks: Subject<Record<string, unknown>>;
  let service: KpiTrendHistoryService;

  beforeEach(() => {
    detail = deferred();
    series = deferred();
    ticks = new Subject();

    TestBed.configureTestingModule({
      providers: [
        KpiTrendHistoryService,
        { provide: InventoryService, useValue: { detail: () => detail.promise } },
        { provide: MeasurementService, useValue: { listSeries: () => series.promise } },
        { provide: MeasurementRealtimeService, useValue: { onCreate$: () => ticks } },
      ],
    });
    service = TestBed.inject(KpiTrendHistoryService);
  });

  it('applies a realtime tick that arrives before the history reads resolved', async () => {
    const states: KpiTrendDataState[] = [];
    const subscription = service
      .data$({ deviceId: '1', fragment: 'c8y_Temperature', series: 'T' })
      .subscribe((s) => states.push(s));
    const latestTime = new Date(Date.now() - 60_000).toISOString();
    // newer than the end of the history read, so not contained in it
    const tickTime = new Date(Date.now() + 60_000).toISOString();

    ticks.next({ time: tickTime, c8y_Temperature: { T: { value: 42, unit: 'C' } } });
    expect(states).toEqual([]);

    detail.resolve({
      data: { c8y_LatestMeasurements: { c8y_Temperature: { T: { value: 1, time: latestTime } } } },
    });
    series.resolve({ data: { values: {} }, res: { ok: true } });
    await new Promise((done) => setTimeout(done));

    expect(states.length).toBe(1);
    expect(states[0].currentValue).toBe(42);
    expect(states[0].currentTime).toBe(tickTime);
    expect(states[0].sparkline.map((p) => p.value)).toEqual([42]);
    subscription.unsubscribe();
  });
});
