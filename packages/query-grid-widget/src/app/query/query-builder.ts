import type { QueryJson } from '~components/query-display/reverse-queries-util.model';
import { UNSUPPORTED_HAS_PROPERTIES } from '~components/query-display/query-validator';
import type { QueryNode, QueryValue } from '../api/query-node';
import { isValidPath } from '../model/config-validation';

/** Bounds for the filters of one request, so no configuration produces an expensive query. */
export const QUERY_LIMITS = {
  /** Levels of one column's filter tree. */
  depth: 4,
  /** Nodes of all column filters together. */
  nodes: 50,
  /** Characters of a string value. */
  valueLength: 256,
} as const;

const COMPARISONS = new Set(['eq', 'ne', 'gt', 'ge', 'lt', 'le']);

/** Thrown for a filter that breaks a rule; the request is then not sent. */
export class QueryRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QueryRejectedError';
  }
}

/**
 * The paths a filter may query: per column its property path and, for date properties,
 * the path with `.date` appended (the inventory query compares dates there).
 */
export class AllowedPaths {
  private readonly paths = new Set<string>();

  constructor(paths: string[][] = []) {
    paths.forEach((p) => this.add(p));
  }

  add(path: string[]): this {
    this.paths.add(path.join('.'));
    this.paths.add([...path, 'date'].join('.'));

    return this;
  }

  has(path: string[]): boolean {
    return this.paths.has(path.join('.'));
  }
}

/** Counts nodes across several filters, so the limit applies to the whole request. */
export interface NodeBudget {
  used: number;
}

/**
 * Turns a filter tree into the query object `QueriesUtil.buildQuery()` serializes, after
 * checking every node: known operators only, paths from `allowed` only, scalar values of
 * the right type and size, and the depth and node limits. Values are quoted and escaped by
 * `QueriesUtil`; the checked paths need no escaping.
 *
 * @throws QueryRejectedError
 */
export function toQueryJson(
  node: QueryNode,
  allowed: AllowedPaths,
  budget: NodeBudget = { used: 0 }
): QueryJson {
  return convert(node, allowed, budget, 1);
}

function convert(
  node: unknown,
  allowed: AllowedPaths,
  budget: NodeBudget,
  depth: number
): QueryJson {
  if (depth > QUERY_LIMITS.depth) {
    throw new QueryRejectedError(`A filter is nested deeper than ${QUERY_LIMITS.depth} levels.`);
  }

  if (++budget.used > QUERY_LIMITS.nodes) {
    throw new QueryRejectedError(`The filters have more than ${QUERY_LIMITS.nodes} conditions.`);
  }

  if (typeof node !== 'object' || node === null || Array.isArray(node)) {
    throw new QueryRejectedError('A filter condition is not an object.');
  }

  const n = node as Record<string, unknown>;
  const op = n['op'];

  if (op === 'and' || op === 'or') {
    const nodes = n['nodes'];

    if (!Array.isArray(nodes) || nodes.length === 0) {
      throw new QueryRejectedError(`An "${op}" group has no conditions.`);
    }

    const children = nodes.map((child) => convert(child, allowed, budget, depth + 1));

    if (children.length === 1) {
      return children[0];
    }

    return op === 'and' ? { __and: children } : { __or: children };
  }

  switch (op) {
    case 'not':
      return { __not: convert(n['node'], allowed, budget, depth + 1) };

    case 'has': {
      const path = checkPath(n['path'], allowed);
      const joined = path.join('.');

      if (UNSUPPORTED_HAS_PROPERTIES.has(joined)) {
        throw new QueryRejectedError(`has(${joined}) is not supported by the inventory query.`);
      }

      return { __has: joined };
    }

    default: {
      if (typeof op !== 'string' || !COMPARISONS.has(op)) {
        throw new QueryRejectedError(`Unknown filter operator "${String(op)}".`);
      }

      const key = checkPath(n['path'], allowed).join('.');
      const value = checkValue(n['value'], op);

      if (op === 'eq') {
        return { [key]: value };
      }

      if (op === 'ne') {
        // the inventory query (and QueriesUtil) has no `ne`
        return { __not: { [key]: value } };
      }

      return { [key]: { [`__${op}`]: value } };
    }
  }
}

function checkPath(path: unknown, allowed: AllowedPaths): string[] {
  if (
    !isValidPath(path) &&
    !(Array.isArray(path) && isValidPath(path.slice(0, -1)) && path.at(-1) === 'date')
  ) {
    throw new QueryRejectedError('A filter uses an invalid property path.');
  }

  if (!allowed.has(path as string[])) {
    throw new QueryRejectedError(
      `A filter uses the property "${(path as string[]).join('.')}", which is not a column of this grid.`
    );
  }

  return path as string[];
}

function checkValue(value: unknown, op: string): QueryValue {
  if (typeof value === 'string') {
    if (value.length > QUERY_LIMITS.valueLength) {
      throw new QueryRejectedError(
        `A filter value is longer than ${QUERY_LIMITS.valueLength} characters.`
      );
    }

    return value;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new QueryRejectedError('A filter value is not a finite number.');
    }

    return value;
  }

  if (typeof value === 'boolean' && (op === 'eq' || op === 'ne')) {
    return value;
  }

  throw new QueryRejectedError(
    `A filter value of type ${typeof value} cannot be used with "${op}".`
  );
}
