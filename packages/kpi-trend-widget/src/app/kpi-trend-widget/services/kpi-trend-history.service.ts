import { Injectable, inject } from '@angular/core';
import { type ISeriesFilter, InventoryService, MeasurementService } from '@c8y/client';
import { MeasurementRealtimeService } from '@c8y/ngx-components';
import { type Observable, filter, from, map, merge, scan } from 'rxjs';
import {
  DEFAULT_TREND_POINT_COUNT,
  DEFAULT_TREND_WINDOW,
  type KpiTrendDataState,
  MAX_TREND_POINT_COUNT,
  type SparklinePoint,
} from '../models/kpi-trend.model';

/** Parameters driving the data fetch and realtime stream. */
export interface KpiTrendDataParams {
  deviceId: string;
  fragment: string;
  series: string;
  trendWindowAmount?: number;
  trendWindowUnit?: 'minute' | 'hour' | 'day';
  trendPointCount?: number;
}

const UNIT_MS: Record<string, number> = { minute: 60_000, hour: 3_600_000, day: 86_400_000 };

/**
 * Aggregation intervals the history is read at, in seconds. Round values only: the series API
 * answered a 7-day window in 2 s at 10 min, but in 24 s at 605 s (measured 2026-11-12).
 */
const BUCKET_LADDER_S = [
  5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21600, 43200, 86400,
];

/**
 * Most buckets one history read may return. Well below the series API's 5,000-value cap, and fine
 * enough that the sliding interval means below stay smooth.
 */
const MAX_BUCKETS = 1500;

/**
 * Measurements summed over one aggregation bucket: the history arrives like this, and realtime
 * ticks are folded into the bucket they fall in, so memory stays bounded by the bucket count.
 */
interface Bucket {
  start: number;
  /** Sum of the measurements' times, for the mean time. */
  tSum: number;
  /** Sum of the measurements' values. */
  sum: number;
  n: number;
}

interface History {
  buckets: Bucket[];
  /** The window ends here: the fetch time, then the newest tick. */
  end: number;
}

/** The newer of two points; `a` on a tie. */
function newer(a: SparklinePoint | null, b: SparklinePoint | null): SparklinePoint | null {
  if (!a) return b;
  if (!b) return a;

  return new Date(b.time).getTime() > new Date(a.time).getTime() ? b : a;
}

/**
 * Splits [start, end] into `count` equal intervals and returns the mean of each non-empty one,
 * placed at the mean time of its measurements. `buckets` must be in ascending time order.
 *
 * Means rather than picked samples: picking every n-th measurement of a noisy series (a
 * temperature every 15 s, 240 values an hour, picked down to 24) draws whichever outliers happen
 * to land on the grid, so the line matched neither the data nor the data point graph's shape.
 */
function intervalMeans(
  buckets: readonly Bucket[],
  start: number,
  end: number,
  count: number
): SparklinePoint[] {
  const width = (end - start) / count;

  if (!(width > 0)) return [];
  const sum = new Array<number>(count).fill(0);
  const tSum = new Array<number>(count).fill(0);
  const n = new Array<number>(count).fill(0);

  for (const b of buckets) {
    const t = b.tSum / b.n;

    if (t < start || t > end) continue;
    const i = Math.min(count - 1, Math.floor((t - start) / width));

    sum[i] += b.sum;
    tSum[i] += b.tSum;
    n[i] += b.n;
  }
  const out: SparklinePoint[] = [];

  for (let i = 0; i < count; i++) {
    if (n[i] > 0) out.push({ value: sum[i] / n[i], time: new Date(tSum[i] / n[i]).toISOString() });
  }

  return out;
}

/**
 * Adds one realtime measurement: into its bucket (aligned like the platform's, to multiples of the
 * interval), the window's end moves to it if it is the newest, and buckets that left the window are
 * dropped. A late measurement lands in its own bucket, wherever that is.
 */
function applyTick(
  history: History,
  tick: SparklinePoint,
  spanMs: number,
  bucketMs: number
): History {
  const t = new Date(tick.time).getTime();
  const end = Math.max(history.end, t);
  const start = Math.floor(t / bucketMs) * bucketMs;
  const firstKept = history.buckets.findIndex((b) => b.start + bucketMs > end - spanMs);
  const buckets = firstKept < 0 ? [] : history.buckets.slice(firstKept);
  let i = buckets.length - 1;

  while (i >= 0 && buckets[i].start > start) i--;

  if (i >= 0 && buckets[i].start === start) {
    const b = buckets[i];

    buckets[i] = { start, tSum: b.tSum + t, sum: b.sum + tick.value, n: b.n + 1 };
  } else {
    buckets.splice(i + 1, 0, { start, tSum: t, sum: tick.value, n: 1 });
  }

  return { buckets, end };
}

/**
 * Data service for the KPI Trend widget.
 *
 * Loading strategy — the current value and the sparkline load independently, so a slow history
 * read never holds back the value:
 * 1. **Current value** — first `c8y_LatestMeasurements[fragment][series]` of the managed object
 *    (`InventoryService.detail(deviceId, { withLatestValues: true })`). Without one, the newest
 *    measurement of the series (`MeasurementService.list`, `revert`, `pageSize: 1`). Without that
 *    either, the widget waits for the first realtime tick.
 * 2. **Sparkline history** — one `/measurement/measurements/series` read of the trend window with
 *    `avg` and `count` per bucket, at the smallest round interval that keeps the window within
 *    `MAX_BUCKETS`. The platform aggregates, so a long window costs one request instead of one
 *    page per 2,000 measurements. The sparkline is the mean of each of `trendPointCount` equal
 *    intervals of the window, weighted by the buckets' counts. Until it arrives, the sparkline is
 *    empty.
 * 3. **Realtime** — `MeasurementRealtimeService.onCreate$()` is subscribed together with the
 *    reads, so no measurement created while they load is lost. Each tick updates the current value
 *    unless a read returned a newer one. Ticks are held until the history arrives, and those newer
 *    than its end are then added to their buckets; the window then ends at the newest tick, older
 *    buckets drop out and the interval means are recomputed.
 *
 * Component-provided (no `providedIn: 'root'`), so it is destroyed with the widget instance.
 */
@Injectable()
export class KpiTrendHistoryService {
  private readonly inventoryService = inject(InventoryService);
  private readonly measurementService = inject(MeasurementService);
  private readonly measurementRealtimeService = inject(MeasurementRealtimeService);

  /**
   * Observable of the combined widget data state. Emits once the current value is resolved (found
   * or not) or the first tick arrives, then whenever the history arrives and on every realtime tick
   * of the configured series. Ticks of the device's other series emit nothing.
   */
  data$(params: KpiTrendDataParams): Observable<KpiTrendDataState> {
    const maxPoints = Math.min(
      params.trendPointCount ?? DEFAULT_TREND_POINT_COUNT,
      MAX_TREND_POINT_COUNT
    );
    const spanMs =
      (params.trendWindowAmount ?? DEFAULT_TREND_WINDOW.amount) *
      (UNIT_MS[params.trendWindowUnit ?? DEFAULT_TREND_WINDOW.unit] ?? UNIT_MS['hour']);
    const bucketS = BUCKET_LADDER_S.find((s) => spanMs / (s * 1000) <= MAX_BUCKETS) ?? 86400;
    const bucketMs = bucketS * 1000;

    const current$ = from(this.fetchCurrent(params.deviceId, params.fragment, params.series));
    const history$ = from(this.fetchHistory(params, spanMs, bucketS));
    const ticks$ = this.measurementRealtimeService.onCreate$(params.deviceId).pipe(
      map((measurement) => this.extractPoint(measurement, params.fragment, params.series)),
      filter((point): point is SparklinePoint => point !== null)
    );

    type Event =
      | { current: SparklinePoint | null }
      | { history: History }
      | { tick: SparklinePoint };
    interface Step {
      current: SparklinePoint | null;
      /** The current value read resolved, or a tick arrived: there is something to show. */
      ready: boolean;
      /** `null` until the history read resolves; ticks seen before that wait in `pending`. */
      history: History | null;
      pending: SparklinePoint[];
    }

    return merge(
      current$.pipe(map((current): Event => ({ current }))),
      history$.pipe(map((history): Event => ({ history }))),
      ticks$.pipe(map((tick): Event => ({ tick })))
    ).pipe(
      scan<Event, Step>(
        (step, event) => {
          if ('current' in event) {
            return { ...step, ready: true, current: newer(step.current, event.current) };
          }

          if ('history' in event) {
            const fetchedUntil = event.history.end;
            // Ticks up to the fetch's end are already in the history.
            const history = step.pending
              .filter((tick) => new Date(tick.time).getTime() > fetchedUntil)
              .reduce((h, tick) => applyTick(h, tick, spanMs, bucketMs), event.history);
            return { ...step, history, pending: [] };
          }
          const current = newer(step.current, event.tick);

          if (!step.history) {
            return { ...step, ready: true, current, pending: [...step.pending, event.tick] };
          }

          return {
            ...step,
            ready: true,
            current,
            history: applyTick(step.history, event.tick, spanMs, bucketMs),
          };
        },
        { current: null, ready: false, history: null, pending: [] }
      ),
      filter((step) => step.ready),
      map(({ current, history }) => ({
        currentValue: current?.value,
        currentTime: current?.time,
        sparkline: history
          ? intervalMeans(history.buckets, history.end - spanMs, history.end, maxPoints)
          : [],
        historyLoading: !history,
      }))
    );
  }

  /**
   * The newest value of the series: from the managed object's `c8y_LatestMeasurements`, or else
   * from the measurement API. `null` when neither has one.
   */
  private async fetchCurrent(
    deviceId: string,
    fragment: string,
    series: string
  ): Promise<SparklinePoint | null> {
    return (
      (await this.fetchLatestValue(deviceId, fragment, series)) ??
      (await this.fetchLatestMeasurement(deviceId, fragment, series))
    );
  }

  /**
   * Reads the newest measurement of the series. `revert` needs a date range; it starts at the epoch
   * and stays open-ended, so a measurement with a device clock ahead of the server's still counts.
   */
  private async fetchLatestMeasurement(
    deviceId: string,
    fragment: string,
    series: string
  ): Promise<SparklinePoint | null> {
    try {
      const { data } = await this.measurementService.list({
        source: deviceId,
        valueFragmentType: fragment,
        valueFragmentSeries: series,
        dateFrom: new Date(0).toISOString(),
        revert: true,
        pageSize: 1,
      });
      const measurement = data?.[0] as Record<string, unknown> | undefined;

      return measurement ? this.extractPoint(measurement, fragment, series) : null;
    } catch {
      return null;
    }
  }

  /** Reads `c8y_LatestMeasurements[fragment][series]` from the managed object. */
  private async fetchLatestValue(
    deviceId: string,
    fragment: string,
    series: string
  ): Promise<SparklinePoint | null> {
    try {
      const { data } = await this.inventoryService.detail(deviceId, {
        withLatestValues: true,
      });
      const latestMeasurements = (data as Record<string, unknown>)['c8y_LatestMeasurements'];

      if (typeof latestMeasurements !== 'object' || latestMeasurements === null) return null;

      const fragmentData = (latestMeasurements as Record<string, unknown>)[fragment];

      if (typeof fragmentData !== 'object' || fragmentData === null) return null;

      const seriesData = (fragmentData as Record<string, unknown>)[series];

      if (typeof seriesData !== 'object' || seriesData === null) return null;

      const { value, time } = seriesData as { value?: unknown; time?: unknown };

      if (typeof value !== 'number' || typeof time !== 'string') return null;

      return { value, time };
    } catch {
      return null;
    }
  }

  /**
   * Reads the window as `avg` + `count` per bucket, oldest first. A platform that ignores
   * `aggregationFunction` answers `min`/`max` only; the bucket's midrange then stands in for its
   * mean, which is close at `MAX_BUCKETS` buckets per window. Any failure yields an empty history,
   * so the widget still shows the current value.
   */
  private async fetchHistory(
    params: KpiTrendDataParams,
    spanMs: number,
    bucketS: number
  ): Promise<{ buckets: Bucket[]; end: number }> {
    const end = Date.now();
    const bucketMs = bucketS * 1000;
    const seriesFilter: ISeriesFilter = {
      source: params.deviceId,
      series: `${params.fragment}.${params.series}`,
      dateFrom: new Date(end - spanMs).toISOString(),
      dateTo: new Date(end).toISOString(),
      aggregationInterval: `${bucketS}s`,
      aggregationFunction: ['avg', 'count'],
    };

    try {
      const { data, res } = await this.measurementService.listSeries(seriesFilter);

      // listSeries resolves on any HTTP status, with the error body as data.
      if (!res.ok) return { buckets: [], end };
      const buckets: Bucket[] = [];

      for (const [time, entries] of Object.entries(data.values ?? {})) {
        const entry = entries?.[0] as {
          min?: number;
          max?: number;
          avg?: number;
          count?: number;
        } | null;

        if (!entry) continue;
        const value =
          entry.avg ??
          (typeof entry.min === 'number' && typeof entry.max === 'number'
            ? (entry.min + entry.max) / 2
            : undefined);

        if (typeof value !== 'number') continue;
        const n = entry.count && entry.count > 0 ? entry.count : 1;
        const start = new Date(time).getTime();
        // The middle of the part of the bucket inside the window: the first and the last bucket
        // reach past it, and a middle outside would drop them from the interval means.
        const mid = (Math.max(start, end - spanMs) + Math.min(start + bucketMs, end)) / 2;

        buckets.push({ start, tSum: mid * n, sum: value * n, n });
      }

      return { buckets: buckets.sort((a, b) => a.start - b.start), end };
    } catch {
      return { buckets: [], end };
    }
  }

  private extractPoint(
    measurement: Record<string, unknown>,
    fragment: string,
    series: string
  ): SparklinePoint | null {
    const fragmentData = measurement[fragment];

    if (typeof fragmentData !== 'object' || fragmentData === null) return null;

    const seriesData = (fragmentData as Record<string, unknown>)[series];

    if (typeof seriesData !== 'object' || seriesData === null) return null;

    const { value } = seriesData as { value?: unknown };
    const time = measurement['time'];

    if (typeof value !== 'number' || typeof time !== 'string') return null;

    return { value, time };
  }
}
