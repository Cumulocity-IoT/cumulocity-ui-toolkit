import { runInInjectionContext } from '@angular/core';
import { ComputedPropertiesService } from '@c8y/ngx-components/asset-properties';
import { gettext } from '@c8y/ngx-components/gettext';
import { from, isObservable, map, type Observable, of, switchMap } from 'rxjs';
import type { CellContext, QueryGridColumnType } from '../api/column-type';
import type { DateFormat, DisplayModel, Tone } from '../api/display-model';
import { toText } from '../template/template-engine';

const TONE_OPTIONS = [
  { value: 'default', label: gettext('Neutral') },
  { value: 'info', label: gettext('Info') },
  { value: 'success', label: gettext('Success') },
  { value: 'warning', label: gettext('Warning') },
  { value: 'danger', label: gettext('Danger') },
];

/** A number, a numeric string, or a measurement-like `{ value, unit }` fragment. */
export function numericValue(value: unknown): { value: number; unit?: string } | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { value };
  }

  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return { value: Number(value) };
  }

  if (typeof value === 'object' && value !== null && 'value' in value) {
    const inner = numericValue(value.value);
    const unit = (value as { unit?: unknown }).unit;

    return inner ? { ...inner, ...(typeof unit === 'string' ? { unit } : {}) } : null;
  }

  return null;
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

// ── text ────────────────────────────────────────────────────────────────────

export const textColumnType: QueryGridColumnType<{ emptyText?: string }> = {
  id: 'text',
  label: gettext('Text'),
  description: gettext('The value as text.'),
  defaultFilterType: 'text',
  configFields: [
    { key: 'emptyText', type: 'input', props: { label: gettext('Text for an empty value') } },
  ],
  toDisplay: (value, { config }) =>
    isEmpty(value)
      ? config.emptyText
        ? { kind: 'text', text: config.emptyText }
        : null
      : { kind: 'text', text: toText(value) },
};

// ── number ──────────────────────────────────────────────────────────────────

export const numberColumnType: QueryGridColumnType<{ unit?: string; decimals?: number }> = {
  id: 'number',
  label: gettext('Number'),
  description: gettext('A localized number with an optional unit.'),
  defaultFilterType: 'range',
  configFields: [
    {
      key: 'unit',
      type: 'input',
      props: {
        label: gettext('Unit'),
        description: gettext('Empty: the unit stored with the value, if any.'),
      },
    },
    {
      key: 'decimals',
      type: 'input',
      props: { type: 'number', label: gettext('Decimals'), min: 0, max: 10 },
    },
  ],
  toDisplay: (value, { config }) => {
    const n = numericValue(value);

    if (!n) {
      return isEmpty(value) ? null : { kind: 'text', text: toText(value) };
    }

    const unit = config.unit || n.unit;

    return {
      kind: 'number',
      value: n.value,
      ...(unit ? { unit } : {}),
      ...(typeof config.decimals === 'number' ? { decimals: config.decimals } : {}),
    };
  },
};

// ── date ────────────────────────────────────────────────────────────────────

export const dateColumnType: QueryGridColumnType<{ format?: DateFormat }> = {
  id: 'date',
  label: gettext('Date'),
  description: gettext('A date and time, absolute or relative to now.'),
  sortPathSuffix: ['date'],
  defaultFilterType: 'date-range',
  defaultConfig: { format: 'medium' },
  configFields: [
    {
      key: 'format',
      type: 'select',
      props: {
        label: gettext('Format'),
        options: [
          { value: 'short', label: gettext('Short') },
          { value: 'medium', label: gettext('Medium') },
          { value: 'relative', label: gettext('Relative, e.g. "5 minutes ago"') },
        ],
      },
    },
  ],
  toDisplay: (value, { config }) => {
    if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
      return isEmpty(value) ? null : { kind: 'text', text: toText(value) };
    }

    return { kind: 'date', iso: value, format: config.format ?? 'medium' };
  },
};

// ── badge ───────────────────────────────────────────────────────────────────

export interface BadgeEntry {
  value: string;
  label?: string;
  tone?: Tone;
}

export interface BadgeConfig {
  values?: BadgeEntry[];
  /** Tone of values without an entry. */
  otherTone?: Tone;
}

export const badgeColumnType: QueryGridColumnType<BadgeConfig> = {
  id: 'badge',
  label: gettext('Badge'),
  description: gettext('A colored label per value; the label always carries the text.'),
  defaultFilterType: 'select',
  defaultConfig: { values: [], otherTone: 'default' },
  configFields: [
    {
      key: 'values',
      type: 'array',
      props: { label: gettext('Values'), addText: gettext('Add value') },
      fieldArray: {
        fieldGroupClassName: 'd-flex gap-8',
        fieldGroup: [
          {
            key: 'value',
            type: 'input',
            className: 'flex-grow',
            props: { label: gettext('Value'), required: true },
          },
          {
            key: 'label',
            type: 'input',
            className: 'flex-grow',
            props: { label: gettext('Label') },
          },
          {
            key: 'tone',
            type: 'select',
            defaultValue: 'default',
            props: { label: gettext('Color'), options: TONE_OPTIONS },
          },
        ],
      },
    },
    {
      key: 'otherTone',
      type: 'select',
      props: { label: gettext('Color of other values'), options: TONE_OPTIONS },
    },
  ],
  toDisplay: (value, { config }) => {
    if (isEmpty(value)) {
      return null;
    }

    const text = toText(value);
    const entry = (config.values ?? []).find((e) => e.value === text);

    return {
      kind: 'badge',
      label: entry?.label || text,
      tone: entry?.tone ?? config.otherTone ?? 'default',
    };
  },
};

// ── progress ────────────────────────────────────────────────────────────────

export interface ProgressConfig {
  min?: number;
  max?: number;
  unit?: string;
  decimals?: number;
  /** At or beyond these values the bar turns to warning or danger. */
  warning?: number;
  danger?: number;
  /** `low`: small values are critical (e.g. a fill level); `high`: large values are. */
  critical?: 'low' | 'high';
}

export const progressColumnType: QueryGridColumnType<ProgressConfig> = {
  id: 'progress',
  label: gettext('Progress bar'),
  description: gettext('A value between a minimum and a maximum, with optional thresholds.'),
  defaultFilterType: 'range',
  defaultConfig: { min: 0, max: 100, unit: '%', critical: 'high' },
  configFields: [
    {
      fieldGroupClassName: 'd-flex gap-8',
      fieldGroup: [
        {
          key: 'min',
          type: 'input',
          className: 'flex-grow',
          props: { type: 'number', label: gettext('Minimum') },
        },
        {
          key: 'max',
          type: 'input',
          className: 'flex-grow',
          props: { type: 'number', label: gettext('Maximum') },
        },
        { key: 'unit', type: 'input', className: 'flex-grow', props: { label: gettext('Unit') } },
        {
          key: 'decimals',
          type: 'input',
          className: 'flex-grow',
          props: { type: 'number', label: gettext('Decimals'), min: 0, max: 10 },
        },
      ],
    },
    {
      key: 'critical',
      type: 'select',
      props: {
        label: gettext('Critical values'),
        options: [
          { value: 'high', label: gettext('High values') },
          { value: 'low', label: gettext('Low values') },
        ],
      },
    },
    {
      fieldGroupClassName: 'd-flex gap-8',
      fieldGroup: [
        {
          key: 'warning',
          type: 'input',
          className: 'flex-grow',
          props: { type: 'number', label: gettext('Warning threshold') },
        },
        {
          key: 'danger',
          type: 'input',
          className: 'flex-grow',
          props: { type: 'number', label: gettext('Danger threshold') },
        },
      ],
    },
  ],
  toDisplay: (value, context) => progressDisplay(value, context),
};

function progressDisplay(
  value: unknown,
  { config }: CellContext<ProgressConfig>
): DisplayModel | null {
  const n = numericValue(value);

  if (!n) {
    return isEmpty(value) ? null : { kind: 'text', text: toText(value) };
  }

  const min = config.min ?? 0;
  const max = config.max ?? 100;
  const percent = max === min ? 0 : ((n.value - min) / (max - min)) * 100;
  const beyond = (threshold?: number) =>
    typeof threshold === 'number' &&
    (config.critical === 'low' ? n.value <= threshold : n.value >= threshold);
  const tone: Tone = beyond(config.danger) ? 'danger' : beyond(config.warning) ? 'warning' : 'info';
  const decimals = config.decimals ?? 0;
  const unit = config.unit ?? n.unit ?? '';
  const label = `${n.value.toFixed(decimals)}${unit && unit !== '%' ? ' ' : ''}${unit}`;

  return { kind: 'progress', percent, label, tone };
}

// ── template ────────────────────────────────────────────────────────────────

export const templateColumnType: QueryGridColumnType<{ template?: string }> = {
  id: 'template',
  label: gettext('Template'),
  description: gettext(
    'Text combining several properties, e.g. "{c8y_Battery.level|number:0} % · {c8y_Battery.status}". Sorting and filtering use the column\'s property.'
  ),
  defaultConfig: { template: '' },
  configFields: [
    {
      key: 'template',
      type: 'textarea',
      props: {
        label: gettext('Template'),
        required: true,
        rows: 2,
        description: gettext(
          'Placeholders: {property.path|formatter:argument}. Formatters: number:decimals, date:short|medium|relative, upper, lower, default:text, map:{"value":"label"}.'
        ),
      },
    },
  ],
  toDisplay: (_value, { config, renderTemplate }) => {
    const text = config.template ? renderTemplate(config.template) : '';

    return text ? { kind: 'text', text } : null;
  },
};

// ── icon ────────────────────────────────────────────────────────────────────

export type IconRuleOperator = 'eq' | 'ne' | 'gt' | 'ge' | 'lt' | 'le' | 'exists' | 'missing';

export interface IconRule {
  operator: IconRuleOperator;
  value?: string;
  icon: string;
  tone?: Tone;
  label?: string;
}

export interface IconConfig {
  rules?: IconRule[];
  /** Show the rule's label (or the value) beside the icon. */
  showLabel?: boolean;
}

export function matchesRule(value: unknown, rule: IconRule): boolean {
  const empty = isEmpty(value);

  switch (rule.operator) {
    case 'exists':
      return !empty;
    case 'missing':
      return empty;
    case 'eq':
      return !empty && toText(value) === (rule.value ?? '');
    case 'ne':
      return toText(value) !== (rule.value ?? '');

    default: {
      const n = numericValue(value);
      const limit = Number(rule.value);

      if (!n || rule.value === undefined || rule.value === '' || !Number.isFinite(limit)) {
        return false;
      }

      return {
        gt: n.value > limit,
        ge: n.value >= limit,
        lt: n.value < limit,
        le: n.value <= limit,
      }[rule.operator];
    }
  }
}

export const iconColumnType: QueryGridColumnType<IconConfig> = {
  id: 'icon',
  label: gettext('Icon'),
  description: gettext('An icon per rule; the first rule that matches the value wins.'),
  defaultFilterType: 'exists',
  defaultConfig: { rules: [], showLabel: false },
  configFields: [
    {
      key: 'rules',
      type: 'array',
      props: { label: gettext('Rules'), addText: gettext('Add rule') },
      fieldArray: {
        fieldGroupClassName: 'd-flex gap-8',
        fieldGroup: [
          {
            key: 'operator',
            type: 'select',
            defaultValue: 'eq',
            props: {
              label: gettext('If the value'),
              options: [
                { value: 'eq', label: gettext('equals') },
                { value: 'ne', label: gettext('does not equal') },
                { value: 'gt', label: gettext('is greater than') },
                { value: 'ge', label: gettext('is at least') },
                { value: 'lt', label: gettext('is less than') },
                { value: 'le', label: gettext('is at most') },
                { value: 'exists', label: gettext('exists') },
                { value: 'missing', label: gettext('is missing') },
              ],
            },
          },
          {
            key: 'value',
            type: 'input',
            className: 'flex-grow',
            props: { label: gettext('Value') },
          },
          {
            key: 'icon',
            type: 'input',
            className: 'flex-grow',
            props: {
              label: gettext('Icon'),
              required: true,
              description: gettext('A platform icon name, e.g. check-circle.'),
            },
          },
          {
            key: 'tone',
            type: 'select',
            defaultValue: 'default',
            props: { label: gettext('Color'), options: TONE_OPTIONS },
          },
          {
            key: 'label',
            type: 'input',
            className: 'flex-grow',
            props: { label: gettext('Label') },
          },
        ],
      },
    },
    {
      key: 'showLabel',
      type: 'checkbox',
      props: { label: gettext('Show the label beside the icon') },
    },
  ],
  toDisplay: (value, { config }) => {
    const rule = (config.rules ?? []).find((r) => matchesRule(value, r));

    if (!rule?.icon) {
      return isEmpty(value) ? null : { kind: 'text', text: toText(value) };
    }

    return {
      kind: 'icon',
      icon: rule.icon,
      tone: rule.tone ?? 'default',
      label: rule.label || toText(value),
      showLabel: config.showLabel === true,
    };
  },
};

// ── link ────────────────────────────────────────────────────────────────────

export interface LinkConfig {
  /** Route template, e.g. `#/device/{id}`. */
  route?: string;
  /** Text template; the value if empty. */
  text?: string;
}

export const linkColumnType: QueryGridColumnType<LinkConfig> = {
  id: 'link',
  label: gettext('Link'),
  description: gettext('A link to a page of the application, e.g. the device or group.'),
  defaultFilterType: 'text',
  defaultConfig: { route: '#/device/{id}' },
  configFields: [
    {
      key: 'route',
      type: 'input',
      props: {
        label: gettext('Route'),
        required: true,
        description: gettext(
          'An application route starting with #/, with placeholders, e.g. #/device/{id} or #/group/{id}.'
        ),
      },
    },
    {
      key: 'text',
      type: 'input',
      props: {
        label: gettext('Text'),
        description: gettext('A template; the property value if empty.'),
      },
    },
  ],
  toDisplay: (value, { config, renderTemplate }) => {
    const text = config.text ? renderTemplate(config.text) : toText(value);

    if (!text) {
      return null;
    }

    const route = config.route ? renderTemplate(config.route, { encodeValues: true }) : '';

    // checked again by sanitizeDisplay: anything but an application route stays text
    return { kind: 'link', text, route };
  },
};

// ── computed ────────────────────────────────────────────────────────────────

export interface ComputedConfig {
  /** Name of a computed property registered with `hookComputedProperty`. */
  property?: string;
  /** Settings passed to the computed property. */
  propertyConfig?: Record<string, unknown>;
}

export const computedColumnType: QueryGridColumnType<ComputedConfig> = {
  id: 'computed',
  label: gettext('Computed property'),
  description: gettext(
    'A value calculated by a computed property of the platform or a plugin. Display only: it cannot be sorted or filtered.'
  ),
  sortable: false,
  filterable: false,
  configFields: [
    {
      key: 'property',
      type: 'input',
      props: {
        label: gettext('Computed property'),
        required: true,
        description: gettext('The name it is registered with, e.g. lastMeasurement.'),
      },
    },
  ],
  toDisplay: (_value, { config, row, injector }) => {
    if (!config.property) {
      return null;
    }

    return from(injector.get(ComputedPropertiesService).getByName(config.property)).pipe(
      switchMap((definition) => {
        if (!definition) {
          return of(null);
        }

        const result: unknown = runInInjectionContext(
          definition.injector ?? injector,
          (): unknown =>
            definition.value({
              config: config.propertyConfig,
              context: row,
              metadata: { mode: 'singleValue' },
            })
        );
        const value$: Observable<unknown> = isObservable(result)
          ? result
          : from(Promise.resolve(result));

        return value$.pipe(
          map((value): DisplayModel | null =>
            isEmpty(value) ? null : { kind: 'text', text: toText(value) }
          )
        );
      })
    );
  },
};

export const BUILTIN_COLUMN_TYPES: QueryGridColumnType[] = [
  textColumnType,
  numberColumnType,
  dateColumnType,
  badgeColumnType,
  progressColumnType,
  templateColumnType,
  iconColumnType,
  linkColumnType,
  computedColumnType,
] as unknown as QueryGridColumnType[];
