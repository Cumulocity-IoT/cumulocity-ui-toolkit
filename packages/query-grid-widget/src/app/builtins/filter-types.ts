import { gettext } from '@c8y/ngx-components/gettext';
import type { FormlyFieldConfig } from '@ngx-formly/core';
import type { FilterContext, QueryGridFilterType } from '../api/filter-type';
import type { QueryNode } from '../api/query-node';
import { LIMITS } from '../model/query-grid-config';
import type { BadgeEntry } from './column-types';

function or(nodes: QueryNode[]): QueryNode | null {
  if (nodes.length === 0) {
    return null;
  }

  return nodes.length === 1 ? nodes[0] : { op: 'or', nodes };
}

function and(nodes: QueryNode[]): QueryNode | null {
  if (nodes.length === 0) {
    return null;
  }

  return nodes.length === 1 ? nodes[0] : { op: 'and', nodes };
}

function finite(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const n = Number(value);

  return Number.isFinite(n) ? n : null;
}

// ── exists ──────────────────────────────────────────────────────────────────

export const existsFilterType: QueryGridFilterType<{ state?: 'present' | 'missing' }> = {
  id: 'exists',
  label: gettext('Has a value'),
  description: gettext('Rows with or without the property.'),
  formFields: () => [
    {
      key: 'state',
      type: 'radio',
      props: {
        label: gettext('Show rows where the property'),
        options: [
          { value: 'present', label: gettext('exists') },
          { value: 'missing', label: gettext('is missing') },
        ],
      },
    },
  ],
  toQuery: (model, { path }) => {
    if (model.state === 'present') {
      return { op: 'has', path };
    }

    return model.state === 'missing' ? { op: 'not', node: { op: 'has', path } } : null;
  },
};

// ── equals ──────────────────────────────────────────────────────────────────

export const equalsFilterType: QueryGridFilterType<{ values?: string }> = {
  id: 'equals',
  label: gettext('Equals one of'),
  description: gettext('Comma-separated values; * matches any text.'),
  formFields: () => [
    {
      key: 'values',
      type: 'input',
      props: {
        label: gettext('Values'),
        placeholder: gettext('e.g. value-a, value-b*'),
        description: gettext('Comma-separated; * matches any text.'),
      },
    },
  ],
  toQuery: (model, { path }) =>
    or(
      (model.values ?? '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
        .slice(0, LIMITS.listEntries)
        .map((value): QueryNode => ({ op: 'eq', path, value }))
    ),
};

// ── select ──────────────────────────────────────────────────────────────────

export interface SelectOption {
  value: string;
  label?: string;
}

export interface SelectConfig {
  options?: SelectOption[];
  /** Offer the values of the column's badge settings. */
  fromColumn?: boolean;
}

/** The options a select filter offers: its own, or those of the column's badges. */
export function selectOptions({
  config,
  columnConfig,
}: FilterContext<SelectConfig>): SelectOption[] {
  const own = config.options ?? [];

  if (!config.fromColumn) {
    return own;
  }

  const badges = (columnConfig['values'] as BadgeEntry[] | undefined) ?? [];

  return badges.map((b) => ({ value: b.value, label: b.label || b.value }));
}

/** Option checkboxes are keyed by position: values may contain any character. */
const optionKey = (index: number) => `option${index}`;

export const selectFilterType: QueryGridFilterType<Record<string, boolean>, SelectConfig> = {
  id: 'select',
  label: gettext('Select from a list'),
  description: gettext('Checkboxes for fixed values, own or from the badge column.'),
  defaultConfig: { options: [], fromColumn: true },
  configFields: [
    {
      key: 'fromColumn',
      type: 'checkbox',
      props: { label: gettext('Offer the values of the badge settings above') },
    },
    {
      key: 'options',
      type: 'array',
      props: { label: gettext('Options'), addText: gettext('Add option') },
      expressions: {
        // an array field's own model is the array: the settings are its parent's
        hide: (field: FormlyFieldConfig) =>
          (field.parent?.model as SelectConfig | undefined)?.fromColumn === true,
      },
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
        ],
      },
    },
  ],
  formFields: (context) =>
    selectOptions(context)
      .slice(0, LIMITS.listEntries)
      .map(
        (option, index): FormlyFieldConfig => ({
          key: optionKey(index),
          type: 'checkbox',
          // unchecked, not indeterminate, before the first click
          defaultValue: false,
          props: { label: option.label || option.value },
        })
      ),
  toQuery: (model, context) =>
    or(
      selectOptions(context)
        .slice(0, LIMITS.listEntries)
        .filter((_, index) => model[optionKey(index)] === true)
        .map((option): QueryNode => ({ op: 'eq', path: context.path, value: option.value }))
    ),
};

// ── range ───────────────────────────────────────────────────────────────────

export const rangeFilterType: QueryGridFilterType<
  { min?: number | string; max?: number | string },
  { unit?: string }
> = {
  id: 'range',
  label: gettext('Number range'),
  description: gettext('A minimum, a maximum or both.'),
  configFields: [
    { key: 'unit', type: 'input', props: { label: gettext('Unit shown in the form') } },
  ],
  formFields: ({ config }) => {
    const unit = config.unit ? ` (${config.unit})` : '';

    return [
      {
        fieldGroupClassName: 'd-flex gap-8',
        fieldGroup: [
          {
            key: 'min',
            type: 'input',
            props: { type: 'number', label: `${gettext('At least')}${unit}` },
          },
          {
            key: 'max',
            type: 'input',
            props: { type: 'number', label: `${gettext('At most')}${unit}` },
          },
        ],
      },
    ];
  },
  toQuery: (model, { path }) => {
    const min = finite(model.min);
    const max = finite(model.max);

    return and([
      ...(min === null ? [] : [{ op: 'ge', path, value: min } as QueryNode]),
      ...(max === null ? [] : [{ op: 'le', path, value: max } as QueryNode]),
    ]);
  },
};

// ── date range ──────────────────────────────────────────────────────────────

function toIso(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const date = new Date(value as string | number | Date);

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export const dateRangeFilterType: QueryGridFilterType<{ after?: string; before?: string }> = {
  id: 'date-range',
  label: gettext('Date range'),
  description: gettext('From, to or both; for date properties.'),
  formFields: () => [
    {
      fieldGroup: [
        { key: 'after', type: 'date-time', props: { label: gettext('From') } },
        { key: 'before', type: 'date-time', props: { label: gettext('To') } },
      ],
    },
  ],
  toQuery: (model, { path }) => {
    // the inventory query compares dates on `<property>.date`
    const datePath = [...path, 'date'];
    const after = toIso(model.after);
    const before = toIso(model.before);

    return and([
      ...(after ? [{ op: 'ge', path: datePath, value: after } as QueryNode] : []),
      ...(before ? [{ op: 'le', path: datePath, value: before } as QueryNode] : []),
    ]);
  },
};

// ── text ────────────────────────────────────────────────────────────────────

export const textFilterType: QueryGridFilterType<{ contains?: string }> = {
  id: 'text',
  label: gettext('Contains text'),
  description: gettext('Rows whose value contains the text.'),
  formFields: () => [{ key: 'contains', type: 'input', props: { label: gettext('Contains') } }],
  toQuery: (model, { path }) => {
    // `*` would widen "contains" to a pattern: the text is taken literally
    const text = (model.contains ?? '').replace(/\*/g, '').trim();

    return text ? { op: 'eq', path, value: `*${text}*` } : null;
  },
};

// ── boolean ─────────────────────────────────────────────────────────────────

export const booleanFilterType: QueryGridFilterType<{ value?: 'true' | 'false' }> = {
  id: 'boolean',
  label: gettext('Yes or no'),
  description: gettext('For true / false properties.'),
  formFields: () => [
    {
      key: 'value',
      type: 'radio',
      props: {
        label: gettext('Show rows where the value is'),
        options: [
          { value: 'true', label: gettext('Yes') },
          { value: 'false', label: gettext('No') },
        ],
      },
    },
  ],
  toQuery: (model, { path }) =>
    model.value === 'true' || model.value === 'false'
      ? { op: 'eq', path, value: model.value === 'true' }
      : null,
};

export const BUILTIN_FILTER_TYPES: QueryGridFilterType[] = [
  existsFilterType,
  equalsFilterType,
  selectFilterType,
  rangeFilterType,
  dateRangeFilterType,
  textFilterType,
  booleanFilterType,
] as unknown as QueryGridFilterType[];
