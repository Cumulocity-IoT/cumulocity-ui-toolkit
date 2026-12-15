import { ReverseQueriesUtil } from '~components/query-display/reverse-queries-util';
import type { QueryJson } from '~components/query-display/reverse-queries-util.model';
import { validateQuery } from '~components/query-display/query-validator';
import {
  type AssetScope,
  CONFIG_VERSION,
  LIMITS,
  PAGE_SIZES,
  type QueryGridColumnConfig,
  type QueryGridConfig,
} from './query-grid-config';

/**
 * A property path segment: a fragment or property name. No dots (they separate segments),
 * no quotes, spaces or brackets (they would end up unescaped in the query: `QueriesUtil`
 * does not escape keys), and no leading `__` (`QueriesUtil` reads such keys as operators).
 */
export const PATH_SEGMENT = /^(?!__)[A-Za-z0-9_-]{1,128}$/;

/** Column ids, column type ids and filter type ids (`acme.health`). */
const ID = /^[A-Za-z0-9_.-]{1,64}$/;
const ASSET_SCOPES: readonly AssetScope[] = ['none', 'children', 'descendants'];
/** Nesting depth of a type's settings object. */
const SETTINGS_DEPTH = 6;

export interface ValidationResult {
  /** The configuration with defaults applied; `null` if it cannot be used. */
  config: QueryGridConfig | null;
  errors: string[];
}

export function isValidPath(path: unknown): path is string[] {
  return (
    Array.isArray(path) &&
    path.length > 0 &&
    path.length <= LIMITS.pathSegments &&
    path.every((s) => typeof s === 'string' && PATH_SEGMENT.test(s))
  );
}

/**
 * Parses the base query into a query object. Embedding the object rather than the string
 * keeps its precedence: a crafted string cannot close its own parentheses and turn the
 * `AND` with the column filters into an `OR`. `null` if it does not parse.
 */
export function parseBaseQuery(baseQuery: string): QueryJson | null {
  if (!baseQuery?.trim() || baseQuery.length > LIMITS.baseQuery) {
    return null;
  }

  return new ReverseQueriesUtil().buildQueryJSON(baseQuery);
}

/**
 * Checks a stored configuration at save and at load: a configuration can be written through
 * the API without the configuration form, so the view trusts no part of it.
 */
export function validateConfig(raw: unknown): ValidationResult {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { config: null, errors: ['The configuration is not an object.'] };
  }

  const version = raw['configVersion'] ?? CONFIG_VERSION;

  if (typeof version !== 'number' || version > CONFIG_VERSION) {
    errors.push(`Unsupported configuration version ${JSON.stringify(version)}.`);
  }

  const baseQuery = raw['baseQuery'];

  if (typeof baseQuery !== 'string' || !baseQuery.trim()) {
    errors.push('A base query is required.');
  } else if (baseQuery.length > LIMITS.baseQuery) {
    errors.push(`The base query is longer than ${LIMITS.baseQuery} characters.`);
  } else if (!parseBaseQuery(baseQuery)) {
    errors.push('The base query cannot be parsed.');
  } else {
    errors.push(...validateQuery(baseQuery));
  }

  const assetScope = raw['assetScope'] ?? 'none';

  if (!ASSET_SCOPES.includes(assetScope as AssetScope)) {
    errors.push(`Unknown asset scope ${JSON.stringify(assetScope)}.`);
  }

  const pageSize = raw['pageSize'] ?? PAGE_SIZES[0];

  if (!PAGE_SIZES.includes(pageSize as (typeof PAGE_SIZES)[number])) {
    errors.push(
      `The page size must be ${PAGE_SIZES.slice(0, -1).join(', ')} or ${PAGE_SIZES.at(-1)}.`
    );
  }

  const refreshInterval = raw['refreshInterval'] ?? 0;

  if (
    !Number.isInteger(refreshInterval) ||
    ((refreshInterval as number) !== 0 &&
      ((refreshInterval as number) < 10 || (refreshInterval as number) > 3600))
  ) {
    errors.push('The refresh interval must be 0 (off) or between 10 and 3600 seconds.');
  }

  const columns = raw['columns'];

  if (!Array.isArray(columns) || columns.length === 0) {
    errors.push('At least one column is required.');
  } else if (columns.length > LIMITS.columns) {
    errors.push(`At most ${LIMITS.columns} columns are allowed.`);
  } else {
    const ids = new Set<string>();

    columns.forEach((column, index) => {
      errors.push(...validateColumn(column, index + 1, ids));
    });
  }

  if (errors.length) {
    return { config: null, errors };
  }

  const config: QueryGridConfig = {
    configVersion: CONFIG_VERSION,
    baseQuery: baseQuery as string,
    assetScope: assetScope as AssetScope,
    pageSize: pageSize as number,
    refreshInterval: refreshInterval as number,
    showSearch: raw['showSearch'] !== false,
    columns: (columns as QueryGridColumnConfig[]).map(normalizeColumn),
  };

  if (isPlainObject(raw['device']) && typeof raw['device']['id'] === 'string') {
    config.device = raw['device'] as QueryGridConfig['device'];
  }

  return { config, errors };
}

function validateColumn(column: unknown, n: number, ids: Set<string>): string[] {
  const errors: string[] = [];

  if (!isPlainObject(column)) {
    return [`Column ${n} is not an object.`];
  }

  const id = column['id'];

  if (typeof id !== 'string' || !ID.test(id)) {
    errors.push(`Column ${n} has an invalid id.`);
  } else if (ids.has(id)) {
    errors.push(`Column ${n} repeats the id "${id}".`);
  } else {
    ids.add(id);
  }

  if (typeof column['header'] !== 'string' || column['header'].length > LIMITS.text) {
    errors.push(`Column ${n} has an invalid header.`);
  }

  if (!isValidPath(column['path'])) {
    errors.push(
      `Column ${n} has an invalid property path (1 to ${LIMITS.pathSegments} names of letters, digits, "_" and "-").`
    );
  }

  if (typeof column['type'] !== 'string' || !ID.test(column['type'])) {
    errors.push(`Column ${n} has an invalid display type.`);
  }

  errors.push(...validateSettings(column['config'] ?? {}, `Column ${n}`));

  const filter = column['filter'];

  if (filter !== undefined && filter !== null) {
    if (!isPlainObject(filter) || typeof filter['type'] !== 'string' || !ID.test(filter['type'])) {
      errors.push(`Column ${n} has an invalid filter.`);
    } else {
      errors.push(...validateSettings(filter['config'] ?? {}, `The filter of column ${n}`));
    }
  }

  return errors;
}

/** A type's settings: plain JSON, bounded in depth, text length and list length. */
function validateSettings(settings: unknown, owner: string): string[] {
  if (!isPlainObject(settings)) {
    return [`${owner}: the settings are not an object.`];
  }

  const errors: string[] = [];

  const walk = (value: unknown, depth: number): void => {
    if (depth > SETTINGS_DEPTH) {
      errors.push(`${owner}: the settings are nested too deeply.`);

      return;
    }

    if (typeof value === 'string') {
      if (value.length > LIMITS.text) {
        errors.push(`${owner}: a text is longer than ${LIMITS.text} characters.`);
      }
    } else if (Array.isArray(value)) {
      if (value.length > LIMITS.listEntries) {
        errors.push(`${owner}: a list has more than ${LIMITS.listEntries} entries.`);
      }
      value.forEach((v) => walk(v, depth + 1));
    } else if (isPlainObject(value)) {
      const entries = Object.entries(value);

      if (entries.length > LIMITS.listEntries) {
        errors.push(`${owner}: an object has more than ${LIMITS.listEntries} entries.`);
      }
      entries.forEach(([, v]) => walk(v, depth + 1));
    } else if (value !== null && typeof value !== 'number' && typeof value !== 'boolean') {
      errors.push(`${owner}: the settings contain a value that is not JSON.`);
    }
  };

  walk(settings, 0);

  return [...new Set(errors)];
}

function normalizeColumn(column: QueryGridColumnConfig): QueryGridColumnConfig {
  return {
    id: column.id,
    header: column.header,
    path: [...column.path],
    type: column.type,
    config: column.config ?? {},
    sortable: column.sortable !== false,
    searchable: column.searchable === true,
    ...(column.filter
      ? { filter: { type: column.filter.type, config: column.filter.config ?? {} } }
      : {}),
  };
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}
