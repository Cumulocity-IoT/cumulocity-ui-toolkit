import { type DisplayModel, type Tone, TONES } from '../api/display-model';

const MAX_TEXT = 1000;
const MAX_PARTS = 10;
const MAX_DEPTH = 3;
/** An application route: `#/` followed by URL-safe characters only. */
const ROUTE = /^#\/[A-Za-z0-9\-._~/%?=&+,;:@]*$/;
const ICON = /^[a-z0-9-]{1,64}$/;
const DATE_FORMATS = ['short', 'medium', 'relative'];

/**
 * Checks what a column type returned before it is rendered: only known kinds and fields,
 * bounded text, known tones and icons. A link whose route is not an application route
 * (`javascript:`, `https://…`, `//host`) is shown as plain text. Anything unusable gives
 * `null`, shown as an empty cell.
 */
export function sanitizeDisplay(model: unknown, depth = 1): DisplayModel | null {
  if (typeof model !== 'object' || model === null || Array.isArray(model)) {
    return null;
  }

  const m = model as Record<string, unknown>;

  switch (m['kind']) {
    case 'text': {
      const text = str(m['text']);

      return text === null ? null : { kind: 'text', text, ...opt('title', str(m['title'])) };
    }

    case 'number': {
      const value = m['value'];

      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return null;
      }

      const decimals = m['decimals'];

      return {
        kind: 'number',
        value,
        ...opt('unit', str(m['unit'])),
        ...(Number.isInteger(decimals) && (decimals as number) >= 0 && (decimals as number) <= 10
          ? { decimals: decimals as number }
          : {}),
      };
    }

    case 'date': {
      const iso = str(m['iso']);

      if (!iso || Number.isNaN(Date.parse(iso))) {
        return null;
      }

      const format = DATE_FORMATS.includes(m['format'] as string)
        ? (m['format'] as 'short' | 'medium' | 'relative')
        : undefined;

      return { kind: 'date', iso, ...(format ? { format } : {}) };
    }

    case 'badge': {
      const label = str(m['label']);

      return label === null ? null : { kind: 'badge', label, tone: tone(m['tone']) ?? 'default' };
    }

    case 'progress': {
      const percent = m['percent'];

      if (typeof percent !== 'number' || !Number.isFinite(percent)) {
        return null;
      }

      return {
        kind: 'progress',
        percent: Math.min(100, Math.max(0, percent)),
        ...opt('label', str(m['label'])),
        ...opt('tone', tone(m['tone'])),
      };
    }

    case 'icon': {
      const icon = typeof m['icon'] === 'string' && ICON.test(m['icon']) ? m['icon'] : null;

      if (!icon) {
        return null;
      }

      return {
        kind: 'icon',
        icon,
        ...opt('tone', tone(m['tone'])),
        ...opt('label', str(m['label'])),
        ...(m['showLabel'] === true ? { showLabel: true } : {}),
      };
    }

    case 'link': {
      const text = str(m['text']);
      const route = typeof m['route'] === 'string' ? m['route'] : '';

      if (text === null) {
        return null;
      }

      return ROUTE.test(route) && route.length <= MAX_TEXT
        ? { kind: 'link', text, route }
        : { kind: 'text', text };
    }

    case 'composite': {
      if (depth >= MAX_DEPTH || !Array.isArray(m['parts'])) {
        return null;
      }

      const parts = (m['parts'] as unknown[])
        .slice(0, MAX_PARTS)
        .map((part) => sanitizeDisplay(part, depth + 1))
        .filter((part): part is DisplayModel => part !== null);

      return parts.length
        ? { kind: 'composite', parts, ...opt('separator', str(m['separator'])) }
        : null;
    }

    default:
      return null;
  }
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value.slice(0, MAX_TEXT) : null;
}

function tone(value: unknown): Tone | null {
  return TONES.includes(value as Tone) ? (value as Tone) : null;
}

function opt<K extends string, V>(key: K, value: V | null): { [P in K]?: V } {
  return (value === null ? {} : { [key]: value }) as { [P in K]?: V };
}
