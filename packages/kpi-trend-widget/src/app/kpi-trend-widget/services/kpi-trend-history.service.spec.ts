import { TestBed } from '@angular/core/testing';
import { InventoryService, MeasurementService } from '@c8y/client';
import { MeasurementRealtimeService } from '@c8y/ngx-components';
import { Subject, type Subscription } from 'rxjs';
import type { KpiTrendDataState } from '../models/kpi-trend.model';
import { type KpiTrendDataParams, KpiTrendHistoryService } from './kpi-trend-history.service';

const PARAMS: KpiTrendDataParams = {
  deviceId: '42',
  fragment: 'c8y_Temperature',
  series: 'T',
  trendWindowAmount: 1,
  trendWindowUnit: 'hour',
  trendPointCount: 12,
};

/** A promise that the test resolves when it wants to. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

/** Lets resolved promises and their `from()` emissions run. */
async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function managedObject(value?: number, time?: string) {
  return {
    data: {
      id: PARAMS.deviceId,
      ...(value === undefined
        ? {}
        : { c8y_LatestMeasurements: { [PARAMS.fragment]: { [PARAMS.series]: { value, time } } } }),
    },
  };
}

function measurement(value: number, time: string) {
  return { time, [PARAMS.fragment]: { [PARAMS.series]: { value, unit: '°C' } } };
}

function seriesResult(values: Record<string, { avg: number; count: number }>) {
  return {
    res: { ok: true },
    data: { values: Object.fromEntries(Object.entries(values).map(([t, v]) => [t, [v]])) },
  };
}

describe('KpiTrendHistoryService', () => {
  let service: KpiTrendHistoryService;
  let inventory: jasmine.SpyObj<InventoryService>;
  let measurements: jasmine.SpyObj<MeasurementService>;
  let ticks: Subject<Record<string, unknown>>;
  let history: ReturnType<typeof deferred<unknown>>;
  let states: KpiTrendDataState[];
  let subscription: Subscription | undefined;

  beforeEach(() => {
    inventory = jasmine.createSpyObj<InventoryService>('InventoryService', ['detail']);
    measurements = jasmine.createSpyObj<MeasurementService>('MeasurementService', [
      'list',
      'listSeries',
    ]);
    ticks = new Subject();
    history = deferred();
    measurements.listSeries.and.returnValue(history.promise as never);
    measurements.list.and.resolveTo({ data: [] } as never);
    states = [];

    TestBed.configureTestingModule({
      providers: [
        KpiTrendHistoryService,
        { provide: InventoryService, useValue: inventory },
        { provide: MeasurementService, useValue: measurements },
        {
          provide: MeasurementRealtimeService,
          useValue: { onCreate$: () => ticks.asObservable() },
        },
      ],
    });
    service = TestBed.inject(KpiTrendHistoryService);
  });

  afterEach(() => subscription?.unsubscribe());

  function subscribe(): void {
    subscription = service.data$(PARAMS).subscribe((state) => states.push(state));
  }

  it('shows the managed object latest value before the history arrives', async () => {
    const time = minutesAgo(1);

    inventory.detail.and.resolveTo(managedObject(21.5, time) as never);

    subscribe();
    await flush();

    expect(states.length).toBe(1);
    expect(states[0]).toEqual({
      currentValue: 21.5,
      currentTime: time,
      sparkline: [],
      historyLoading: true,
    });
    expect(measurements.list).not.toHaveBeenCalled();
  });

  it('adds the sparkline when the history arrives, keeping the value', async () => {
    const time = minutesAgo(1);

    inventory.detail.and.resolveTo(managedObject(21.5, time) as never);

    subscribe();
    await flush();
    history.resolve(
      seriesResult({
        [minutesAgo(50)]: { avg: 18, count: 4 },
        [minutesAgo(10)]: { avg: 21, count: 4 },
      })
    );
    await flush();

    const last = states[states.length - 1];

    expect(last.currentValue).toBe(21.5);
    expect(last.sparkline.length).toBe(2);
    expect(last.historyLoading).toBeFalse();
  });

  it('falls back to the measurement API without a managed object latest value', async () => {
    const time = minutesAgo(3);

    inventory.detail.and.resolveTo(managedObject() as never);
    measurements.list.and.resolveTo({ data: [measurement(19, time)] } as never);

    subscribe();
    await flush();

    expect(measurements.list).toHaveBeenCalledWith(
      jasmine.objectContaining({
        source: PARAMS.deviceId,
        valueFragmentType: PARAMS.fragment,
        valueFragmentSeries: PARAMS.series,
        revert: true,
        pageSize: 1,
      })
    );
    expect(states[0]).toEqual({
      currentValue: 19,
      currentTime: time,
      sparkline: [],
      historyLoading: true,
    });
  });

  it('falls back to the measurement API when the managed object read fails', async () => {
    const time = minutesAgo(3);

    inventory.detail.and.rejectWith(new Error('403'));
    measurements.list.and.resolveTo({ data: [measurement(19, time)] } as never);

    subscribe();
    await flush();

    expect(states[0].currentValue).toBe(19);
  });

  it('without any stored value, ends loading empty and waits for a realtime measurement', async () => {
    inventory.detail.and.resolveTo(managedObject() as never);

    subscribe();
    await flush();

    expect(states.length).toBe(1);
    expect(states[0].currentValue).toBeUndefined();

    const time = new Date().toISOString();

    ticks.next(measurement(23, time));

    expect(states[states.length - 1]).toEqual(
      jasmine.objectContaining({ currentValue: 23, currentTime: time })
    );
  });

  it('shows a realtime measurement that arrives before the reads resolve', async () => {
    const reads = deferred<unknown>();

    inventory.detail.and.returnValue(reads.promise as never);

    subscribe();
    const time = new Date().toISOString();

    ticks.next(measurement(24, time));

    expect(states.length).toBe(1);
    expect(states[0].currentValue).toBe(24);

    // An older stored value must not replace the newer tick.
    reads.resolve(managedObject(20, minutesAgo(5)));
    await flush();

    expect(states[states.length - 1].currentValue).toBe(24);
  });

  it('ignores realtime measurements of other series', async () => {
    inventory.detail.and.resolveTo(managedObject(21.5, minutesAgo(1)) as never);

    subscribe();
    await flush();
    ticks.next({ time: new Date().toISOString(), c8y_Other: { X: { value: 1 } } });

    expect(states.length).toBe(1);
  });
});
