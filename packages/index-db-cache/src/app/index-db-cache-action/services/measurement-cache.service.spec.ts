import { TestBed } from '@angular/core/testing';
import { COVERAGE_TTL_MS } from './interceptor-helpers';
import { MeasurementCacheService } from './measurement-cache.service';

describe('MeasurementCacheService.computeGaps', () => {
  let service: MeasurementCacheService;

  // Helpers to build ISO strings and Dates from short notation
  const iso = (s: string): string => new Date(s).toISOString();
  const d = (s: string): Date => new Date(s);

  beforeEach(() => {
    service = TestBed.inject(MeasurementCacheService);
  });

  it('returns the full range as one gap when coverage is empty', () => {
    const gaps = service.computeGaps([], d('2024-01-01T00:00:00Z'), d('2024-01-01T12:00:00Z'));

    expect(gaps.length).toBe(1);
    expect(gaps[0].from).toEqual(d('2024-01-01T00:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T12:00:00Z'));
  });

  it('returns no gaps when coverage exactly matches the requested range', () => {
    const coverage = [{ from: iso('2024-01-01T00:00:00Z'), to: iso('2024-01-01T12:00:00Z') }];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(0);
  });

  it('returns no gaps when coverage is a superset of the requested range', () => {
    const coverage = [{ from: iso('2023-12-31T00:00:00Z'), to: iso('2024-01-02T00:00:00Z') }];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(0);
  });

  it('returns the full range as one gap when coverage is entirely before the range', () => {
    const coverage = [{ from: iso('2023-12-30T00:00:00Z'), to: iso('2023-12-31T00:00:00Z') }];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(1);
    expect(gaps[0].from).toEqual(d('2024-01-01T00:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T12:00:00Z'));
  });

  it('returns the full range as one gap when coverage is entirely after the range', () => {
    const coverage = [{ from: iso('2024-01-02T00:00:00Z'), to: iso('2024-01-03T00:00:00Z') }];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(1);
    expect(gaps[0].from).toEqual(d('2024-01-01T00:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T12:00:00Z'));
  });

  it('returns a gap at the start when coverage begins after dateFrom', () => {
    const coverage = [{ from: iso('2024-01-01T06:00:00Z'), to: iso('2024-01-01T12:00:00Z') }];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(1);
    expect(gaps[0].from).toEqual(d('2024-01-01T00:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T06:00:00Z'));
  });

  it('returns a gap at the end when coverage ends before dateTo', () => {
    const coverage = [{ from: iso('2024-01-01T00:00:00Z'), to: iso('2024-01-01T06:00:00Z') }];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(1);
    expect(gaps[0].from).toEqual(d('2024-01-01T06:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T12:00:00Z'));
  });

  it('returns a single middle gap when coverage appears before and after it', () => {
    const coverage = [
      { from: iso('2024-01-01T00:00:00Z'), to: iso('2024-01-01T04:00:00Z') },
      { from: iso('2024-01-01T08:00:00Z'), to: iso('2024-01-01T12:00:00Z') },
    ];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(1);
    expect(gaps[0].from).toEqual(d('2024-01-01T04:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T08:00:00Z'));
  });

  it('returns start-gap and end-gap when a single interval covers only the middle', () => {
    const coverage = [{ from: iso('2024-01-01T04:00:00Z'), to: iso('2024-01-01T08:00:00Z') }];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(2);
    expect(gaps[0].from).toEqual(d('2024-01-01T00:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T04:00:00Z'));
    expect(gaps[1].from).toEqual(d('2024-01-01T08:00:00Z'));
    expect(gaps[1].to).toEqual(d('2024-01-01T12:00:00Z'));
  });

  it('merges overlapping coverage intervals before computing gaps', () => {
    // Two intervals overlap: [00-06] and [04-10] merge into [00-10], leaving one gap [10-12]
    const coverage = [
      { from: iso('2024-01-01T00:00:00Z'), to: iso('2024-01-01T06:00:00Z') },
      { from: iso('2024-01-01T04:00:00Z'), to: iso('2024-01-01T10:00:00Z') },
    ];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(1);
    expect(gaps[0].from).toEqual(d('2024-01-01T10:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T12:00:00Z'));
  });

  it('correctly handles coverage provided out-of-order', () => {
    const coverage = [
      { from: iso('2024-01-01T08:00:00Z'), to: iso('2024-01-01T12:00:00Z') },
      { from: iso('2024-01-01T00:00:00Z'), to: iso('2024-01-01T04:00:00Z') },
    ];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(1);
    expect(gaps[0].from).toEqual(d('2024-01-01T04:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T08:00:00Z'));
  });

  it('excludes coverage that only touches the boundary (to === reqFrom)', () => {
    // Interval ends exactly at dateFrom — not overlapping (to > reqFrom is false)
    const coverage = [{ from: iso('2023-12-31T00:00:00Z'), to: iso('2024-01-01T00:00:00Z') }];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(1);
    expect(gaps[0].from).toEqual(d('2024-01-01T00:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T12:00:00Z'));
  });

  it('produces two separate gaps when three coverage intervals leave two holes', () => {
    const coverage = [
      { from: iso('2024-01-01T00:00:00Z'), to: iso('2024-01-01T02:00:00Z') },
      { from: iso('2024-01-01T04:00:00Z'), to: iso('2024-01-01T06:00:00Z') },
      { from: iso('2024-01-01T08:00:00Z'), to: iso('2024-01-01T12:00:00Z') },
    ];

    const gaps = service.computeGaps(
      coverage,
      d('2024-01-01T00:00:00Z'),
      d('2024-01-01T12:00:00Z')
    );

    expect(gaps.length).toBe(2);
    expect(gaps[0].from).toEqual(d('2024-01-01T02:00:00Z'));
    expect(gaps[0].to).toEqual(d('2024-01-01T04:00:00Z'));
    expect(gaps[1].from).toEqual(d('2024-01-01T06:00:00Z'));
    expect(gaps[1].to).toEqual(d('2024-01-01T08:00:00Z'));
  });
});

describe('MeasurementCacheService.getCoverage', () => {
  let service: MeasurementCacheService;
  // A source of its own per test: the database name is fixed, the records must not meet another test's.
  let source: string;

  function putCoverage(records: Record<string, unknown>[]): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('c8y-measurement-cache');

      open.onerror = () => reject(new Error(String(open.error)));

      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('coverage', 'readwrite');

        records.forEach((r) => tx.objectStore('coverage').put(r));

        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(new Error(String(tx.error)));
      };
    });
  }

  function coverageCount(): Promise<number> {
    return new Promise<number>((resolve, reject) => {
      const open = indexedDB.open('c8y-measurement-cache');

      open.onerror = () => reject(new Error(String(open.error)));

      open.onsuccess = () => {
        const db = open.result;
        const req = db
          .transaction('coverage', 'readonly')
          .objectStore('coverage')
          .count(IDBKeyRange.bound([source, '', '', ''], [source, '￿', '￿', '￿']));

        req.onsuccess = () => {
          db.close();
          resolve(req.result);
        };
        req.onerror = () => reject(new Error(String(req.error)));
      };
    });
  }

  beforeEach(async () => {
    service = TestBed.inject(MeasurementCacheService);
    source = `coverage-ttl-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await service.getCoverage(source, 'c8y_T', 'T'); // opens the database and creates the stores
  });

  afterEach(async () => {
    await service.clearForSource(source);
  });

  it('expires coverage records without a timestamp or older than the TTL and deletes them', async () => {
    const base = {
      source,
      fragmentType: 'c8y_T',
      fragmentSeries: 'T',
      to: '2024-01-02T00:00:00.000Z',
    };

    await putCoverage([
      { ...base, from: '2024-01-01T00:00:00.000Z' }, // legacy record, no storedAt
      { ...base, from: '2024-01-01T01:00:00.000Z', storedAt: Date.now() - COVERAGE_TTL_MS - 1000 },
    ]);

    expect(await service.getCoverage(source, 'c8y_T', 'T')).toEqual([]);
    expect(await coverageCount()).toBe(0);
  });

  it('returns a fresh coverage record and keeps it', async () => {
    await putCoverage([
      {
        source,
        fragmentType: 'c8y_T',
        fragmentSeries: 'T',
        from: '2024-01-01T00:00:00.000Z',
        to: '2024-01-02T00:00:00.000Z',
        storedAt: Date.now(),
      },
    ]);

    expect(await service.getCoverage(source, 'c8y_T', 'T')).toEqual([
      { from: '2024-01-01T00:00:00.000Z', to: '2024-01-02T00:00:00.000Z' },
    ]);
    expect(await coverageCount()).toBe(1);
  });
});
