import { QueriesUtil } from '@c8y/client';
import type { QueryNode } from '../api/query-node';
import { AllowedPaths, QUERY_LIMITS, QueryRejectedError, toQueryJson } from './query-builder';

describe('query builder', () => {
  const util = new QueriesUtil();
  const allowed = new AllowedPaths([
    ['name'],
    ['c8y_Battery', 'level'],
    ['lastUpdated'],
    ['active'],
  ]);
  const build = (node: QueryNode) => util.buildQuery(toQueryJson(node, allowed));

  it('serializes comparisons, has, not and groups', () => {
    expect(build({ op: 'eq', path: ['name'], value: 'Pump*' })).toBe("$filter=(name eq 'Pump*')");
    expect(build({ op: 'ge', path: ['c8y_Battery', 'level'], value: 20 })).toBe(
      '$filter=(c8y_Battery.level ge 20f)'
    );
    expect(build({ op: 'eq', path: ['active'], value: true })).toBe('$filter=(active eq true)');
    expect(build({ op: 'has', path: ['c8y_Battery', 'level'] })).toBe(
      '$filter=(has(c8y_Battery.level))'
    );
    expect(
      build({
        op: 'or',
        nodes: [
          { op: 'eq', path: ['name'], value: 'a' },
          { op: 'eq', path: ['name'], value: 'b' },
        ],
      })
    ).toBe("$filter=((name eq 'a') or (name eq 'b'))");
  });

  it('expresses ne as not(eq), which the inventory query understands', () => {
    expect(build({ op: 'ne', path: ['name'], value: 'x' })).toBe("$filter=(not(name eq 'x'))");
  });

  it('compares dates on the .date path of a column', () => {
    expect(
      build({ op: 'ge', path: ['lastUpdated', 'date'], value: '2026-01-01T00:00:00.000Z' })
    ).toBe("$filter=(lastUpdated.date ge '2026-01-01T00:00:00.000Z')");
  });

  describe('T4 query injection (OWASP API8)', () => {
    it('keeps a quote in a value inside the string literal', () => {
      const query = build({ op: 'eq', path: ['name'], value: "') or (has(c8y_IsDevice)" });

      expect(query).toBe("$filter=(name eq ''') or (has(c8y_IsDevice)')");
    });

    it('rejects paths that are not columns of the grid', () => {
      expect(() => build({ op: 'eq', path: ['c8y_Secret'], value: 'x' })).toThrowError(
        QueryRejectedError,
        /not a column/
      );
    });

    it('rejects path segments that would end up unescaped in the query', () => {
      for (const path of [["name') or (has(x"], ['name eq 1 or id'], ['__bygroupid'], [''], []]) {
        expect(() => build({ op: 'eq', path, value: 'x' }))
          .withContext(JSON.stringify(path))
          .toThrowError(QueryRejectedError);
      }
    });

    it('rejects unknown operators and non-scalar values', () => {
      expect(() => build({ op: 'bygroupid', path: ['name'], value: '1' } as never)).toThrowError(
        QueryRejectedError
      );
      expect(() =>
        build({ op: 'eq', path: ['name'], value: { __has: 'x' } } as never)
      ).toThrowError(QueryRejectedError);
      expect(() => build({ op: 'gt', path: ['name'], value: true })).toThrowError(
        QueryRejectedError
      );
      expect(() => build({ op: 'gt', path: ['name'], value: NaN })).toThrowError(
        QueryRejectedError
      );
    });

    it('rejects has() on standard properties the inventory query does not support', () => {
      expect(() => build({ op: 'has', path: ['name'] })).toThrowError(
        QueryRejectedError,
        /has\(name\)/
      );
    });
  });

  describe('T5 expensive queries (OWASP API4)', () => {
    it('rejects more conditions than the limit', () => {
      const nodes: QueryNode[] = Array.from({ length: 200 }, (_, i) => ({
        op: 'eq',
        path: ['name'],
        value: `v${i}`,
      }));

      expect(() => build({ op: 'or', nodes })).toThrowError(QueryRejectedError, /more than 50/);
    });

    it('counts the conditions of all filters of one request together', () => {
      const budget = { used: 0 };
      const node: QueryNode = {
        op: 'or',
        nodes: Array.from({ length: 30 }, () => ({ op: 'eq', path: ['name'], value: 'x' })),
      };

      toQueryJson(node, allowed, budget);
      expect(() => toQueryJson(node, allowed, budget)).toThrowError(QueryRejectedError);
    });

    it('rejects deep nesting', () => {
      let node: QueryNode = { op: 'eq', path: ['name'], value: 'x' };

      for (let i = 0; i < QUERY_LIMITS.depth; i++) {
        node = { op: 'not', node };
      }

      expect(() => build(node)).toThrowError(QueryRejectedError, /deeper/);
    });

    it('rejects long values and empty groups', () => {
      expect(() =>
        build({ op: 'eq', path: ['name'], value: 'x'.repeat(QUERY_LIMITS.valueLength + 1) })
      ).toThrowError(QueryRejectedError);
      expect(() => build({ op: 'and', nodes: [] })).toThrowError(QueryRejectedError);
    });
  });
});
