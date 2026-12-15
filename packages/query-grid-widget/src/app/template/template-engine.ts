import type { DateFormat } from '../api/display-model';

/**
 * Text templates for cells and links, e.g. `{c8y_Battery.level|number:1} %` or
 * `#/device/{id}`. Placeholders are `{path|formatter:argument|…}`; `{{` and `}}` give
 * literal braces. The result is plain text: no value and no template is ever read as markup.
 *
 * Formatters, a fixed set:
 * - `number:decimals` – localized number
 * - `date:short|medium|relative` – localized date
 * - `upper`, `lower`
 * - `default:text` – for a missing or empty value
 * - `map:{"from":"to",…}` – replaces known values
 * - `url` – percent-encodes the value (applied to every placeholder of a link route)
 */

export interface TemplateFormatters {
  number(value: number, decimals?: number): string;
  date(iso: string, format: DateFormat): string;
}

interface Placeholder {
  path: string[];
  pipes: { name: string; arg?: string }[];
}

type Part = string | Placeholder;

const FORMATTERS = new Set(['number', 'date', 'upper', 'lower', 'default', 'map', 'url']);
const MAX_PARTS = 50;
const cache = new Map<string, Part[]>();

export class TemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TemplateError';
  }
}

/** Parses a template; the result is cached per template string. @throws TemplateError */
export function parseTemplate(template: string): Part[] {
  const cached = cache.get(template);

  if (cached) {
    return cached;
  }

  const parts: Part[] = [];
  let text = '';
  let i = 0;

  while (i < template.length) {
    const c = template[i];

    if ((c === '{' || c === '}') && template[i + 1] === c) {
      text += c;
      i += 2;
      continue;
    }

    if (c === '}') {
      throw new TemplateError(`Unexpected "}" at position ${i + 1}.`);
    }

    if (c !== '{') {
      text += c;
      i++;
      continue;
    }

    const end = findPlaceholderEnd(template, i + 1);

    if (end < 0) {
      throw new TemplateError(`The placeholder at position ${i + 1} is not closed.`);
    }

    if (text) {
      parts.push(text);
      text = '';
    }

    parts.push(parsePlaceholder(template.slice(i + 1, end)));
    i = end + 1;

    if (parts.length > MAX_PARTS) {
      throw new TemplateError(`A template may have at most ${MAX_PARTS} parts.`);
    }
  }

  if (text) {
    parts.push(text);
  }

  if (cache.size > 500) {
    cache.clear();
  }
  cache.set(template, parts);

  return parts;
}

/** Renders a template against an object, e.g. a managed object. */
export function renderTemplate(
  template: string,
  source: unknown,
  formatters: TemplateFormatters,
  options: { encodeValues?: boolean } = {}
): string {
  return parseTemplate(template)
    .map((part) => {
      if (typeof part === 'string') {
        return part;
      }

      let value: unknown = readPath(source, part.path);

      for (const pipe of part.pipes) {
        value = applyFormatter(value, pipe.name, pipe.arg, formatters);
      }

      const text = toText(value);

      return options.encodeValues ? encodeURIComponent(text) : text;
    })
    .join('');
}

/** The property paths a template reads, e.g. to request or validate them. */
export function templatePaths(template: string): string[][] {
  return parseTemplate(template)
    .filter((p): p is Placeholder => typeof p !== 'string')
    .map((p) => p.path);
}

/** Reads a nested property; own properties only, so `__proto__` and the like are never reached. */
export function readPath(source: unknown, path: string[]): unknown {
  let value: unknown = source;

  for (const segment of path) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, segment)) {
      return undefined;
    }
    value = (value as Record<string, unknown>)[segment];
  }

  return value;
}

/** A value as cell text: objects as compact JSON, nothing for null or undefined. */
export function toText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  switch (typeof value) {
    case 'string':
      return value;
    case 'number':
    case 'boolean':
    case 'bigint':
      return value.toString();

    case 'object':
      try {
        return JSON.stringify(value);
      } catch {
        return '';
      }
    default:
      return '';
  }
}

function findPlaceholderEnd(template: string, from: number): number {
  let inQuote = false;
  // a `map` argument is a JSON object: its braces do not end the placeholder
  let depth = 0;

  for (let i = from; i < template.length; i++) {
    const c = template[i];

    if (c === '"') {
      inQuote = !inQuote;
    } else if (!inQuote && c === '{') {
      depth++;
    } else if (!inQuote && c === '}') {
      if (depth === 0) {
        return i;
      }
      depth--;
    }
  }

  return -1;
}

function parsePlaceholder(body: string): Placeholder {
  const [rawPath, ...rawPipes] = splitPipes(body);
  const pathText = rawPath.trim();

  if (!/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/.test(pathText) || pathText.includes('__')) {
    throw new TemplateError(`"${pathText}" is not a property path.`);
  }

  const pipes = rawPipes.map((raw) => {
    const colon = raw.indexOf(':');
    const name = (colon < 0 ? raw : raw.slice(0, colon)).trim();
    const arg = colon < 0 ? undefined : raw.slice(colon + 1).trim();

    if (!FORMATTERS.has(name)) {
      throw new TemplateError(`Unknown formatter "${name}".`);
    }

    if (name === 'map') {
      parseMap(arg);
    }

    return { name, arg };
  });

  return { path: pathText.split('.'), pipes };
}

/** Splits at `|` outside of quotes and braces. */
function splitPipes(body: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inQuote = false;

  for (const c of body) {
    if (c === '"') {
      inQuote = !inQuote;
    } else if (!inQuote && c === '{') {
      depth++;
    } else if (!inQuote && c === '}') {
      depth--;
    }

    if (c === '|' && !inQuote && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += c;
    }
  }
  parts.push(current);

  return parts;
}

function parseMap(arg: string | undefined): Record<string, string> {
  try {
    const map = JSON.parse(arg ?? '') as unknown;

    if (
      typeof map === 'object' &&
      map !== null &&
      !Array.isArray(map) &&
      Object.values(map).every((v) => typeof v === 'string')
    ) {
      return map as Record<string, string>;
    }
  } catch {
    // reported below
  }

  throw new TemplateError('The "map" formatter needs a JSON object of texts, e.g. map:{"a":"A"}.');
}

function applyFormatter(
  value: unknown,
  name: string,
  arg: string | undefined,
  formatters: TemplateFormatters
): unknown {
  switch (name) {
    case 'number': {
      const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

      if (typeof n !== 'number' || !Number.isFinite(n)) {
        return value;
      }

      const decimals = arg === undefined || arg === '' ? undefined : Number(arg);

      return formatters.number(
        n,
        decimals !== undefined && Number.isInteger(decimals) && decimals >= 0 && decimals <= 10
          ? decimals
          : undefined
      );
    }

    case 'date': {
      const iso = typeof value === 'string' ? value : undefined;

      if (!iso || Number.isNaN(Date.parse(iso))) {
        return value;
      }

      const format = (['short', 'medium', 'relative'] as const).find((f) => f === arg) ?? 'medium';

      return formatters.date(iso, format);
    }

    case 'upper':
      return toText(value).toUpperCase();

    case 'lower':
      return toText(value).toLowerCase();

    case 'default':
      return toText(value) === '' ? unquote(arg ?? '') : value;

    case 'map': {
      const map = parseMap(arg);
      const key = toText(value);

      return Object.hasOwn(map, key) ? map[key] : value;
    }

    case 'url':
      return encodeURIComponent(toText(value));

    default:
      return value;
  }
}

function unquote(text: string): string {
  return /^(["']).*\1$/.test(text) ? text.slice(1, -1) : text;
}

/** Formatters on the browser's `Intl`, for tests and as a fallback. */
export function intlFormatters(locale?: string): TemplateFormatters {
  return {
    number: (value, decimals) =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals ?? 3,
      }).format(value),
    date: (iso, format) => {
      const date = new Date(iso);

      if (format === 'relative') {
        return relativeTime(date, locale);
      }

      return new Intl.DateTimeFormat(locale, {
        dateStyle: format === 'short' ? 'short' : 'medium',
        timeStyle: 'short',
      }).format(date);
    },
  };
}

function relativeTime(date: Date, locale?: string): string {
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
    ['second', 1],
  ];
  const [unit, size] = units.find(([, s]) => Math.abs(seconds) >= s) ?? ['second', 1];

  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
    Math.round(seconds / size),
    unit
  );
}
