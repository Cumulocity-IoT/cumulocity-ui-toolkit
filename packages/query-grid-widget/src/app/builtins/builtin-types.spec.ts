import { Injector } from '@angular/core';
import type { IManagedObject } from '@c8y/client';
import type { CellContext, QueryGridColumnType } from '../api/column-type';
import type { FilterContext } from '../api/filter-type';
import { intlFormatters, renderTemplate } from '../template/template-engine';
import {
  badgeColumnType,
  iconColumnType,
  linkColumnType,
  numberColumnType,
  progressColumnType,
  templateColumnType,
} from './column-types';
import {
  booleanFilterType,
  dateRangeFilterType,
  equalsFilterType,
  existsFilterType,
  rangeFilterType,
  selectFilterType,
  textFilterType,
} from './filter-types';

describe('built-in types', () => {
  const row = { id: '7', name: 'Pump 7', level: 42, status: 'on' } as unknown as IManagedObject;

  function cell<C extends object>(type: QueryGridColumnType<C>, value: unknown, config: C) {
    const context: CellContext<C> = {
      row,
      config,
      path: ['x'],
      injector: Injector.NULL,
      renderTemplate: (t, o) => renderTemplate(t, row, intlFormatters('en-US'), o),
    };

    return type.toDisplay(value, context);
  }

  function filter(config: object = {}, columnConfig: Record<string, unknown> = {}): FilterContext {
    return { path: ['level'], config: config as Record<string, unknown>, columnConfig };
  }

  describe('column types', () => {
    it('badge maps values to labels and tones and falls back to the value', () => {
      const config = { values: [{ value: 'on', label: 'Running', tone: 'success' as const }] };

      expect(cell(badgeColumnType, 'on', config)).toEqual({
        kind: 'badge',
        label: 'Running',
        tone: 'success',
      });
      expect(cell(badgeColumnType, 'off', config)).toEqual({
        kind: 'badge',
        label: 'off',
        tone: 'default',
      });
      expect(cell(badgeColumnType, undefined, config)).toBeNull();
    });

    it('number takes the unit of a measurement-like fragment', () => {
      expect(cell(numberColumnType, { value: 3.5, unit: 'bar' }, {})).toEqual({
        kind: 'number',
        value: 3.5,
        unit: 'bar',
      });
      expect(cell(numberColumnType, 'n/a', {})).toEqual({ kind: 'text', text: 'n/a' });
    });

    it('progress scales to min and max and colors by threshold', () => {
      expect(
        cell(progressColumnType, 15, {
          min: 0,
          max: 50,
          warning: 20,
          danger: 10,
          critical: 'low',
          unit: 'm',
        })
      ).toEqual({ kind: 'progress', percent: 30, label: '15 m', tone: 'warning' });
    });

    it('template combines properties of the row', () => {
      expect(
        cell(templateColumnType, undefined, { template: '{name} · {level|number:1}' })
      ).toEqual({
        kind: 'text',
        text: 'Pump 7 · 42.0',
      });
    });

    it('icon takes the first matching rule', () => {
      const config = {
        rules: [
          {
            operator: 'lt' as const,
            value: '10',
            icon: 'warning',
            tone: 'danger' as const,
            label: 'Low',
          },
          { operator: 'exists' as const, icon: 'check-circle', tone: 'success' as const },
        ],
      };

      expect(cell(iconColumnType, 5, config)).toEqual(
        jasmine.objectContaining({ icon: 'warning', label: 'Low' })
      );
      expect(cell(iconColumnType, 50, config)).toEqual(
        jasmine.objectContaining({ icon: 'check-circle' })
      );
    });

    it('link renders an encoded route', () => {
      expect(cell(linkColumnType, 'Pump 7', { route: '#/device/{id}' })).toEqual({
        kind: 'link',
        text: 'Pump 7',
        route: '#/device/7',
      });
    });
  });

  describe('filter types', () => {
    it('exists and boolean', () => {
      expect(existsFilterType.toQuery({ state: 'present' }, filter())).toEqual({
        op: 'has',
        path: ['level'],
      });
      expect(existsFilterType.toQuery({ state: 'missing' }, filter())).toEqual({
        op: 'not',
        node: { op: 'has', path: ['level'] },
      });
      expect(booleanFilterType.toQuery({ value: 'false' }, filter())).toEqual({
        op: 'eq',
        path: ['level'],
        value: false,
      });
      expect(booleanFilterType.toQuery({}, filter())).toBeNull();
    });

    it('equals splits values', () => {
      expect(equalsFilterType.toQuery({ values: 'a, b*,' }, filter())).toEqual({
        op: 'or',
        nodes: [
          { op: 'eq', path: ['level'], value: 'a' },
          { op: 'eq', path: ['level'], value: 'b*' },
        ],
      });
    });

    it('select offers the badge values and queries the checked ones', () => {
      const context = filter(
        { fromColumn: true },
        { values: [{ value: 'on', label: 'Running' }, { value: 'off' }] }
      );

      expect(selectFilterType.formFields(context).map((f) => f.props?.label)).toEqual([
        'Running',
        'off',
      ]);
      expect(selectFilterType.toQuery({ option1: true }, context)).toEqual({
        op: 'eq',
        path: ['level'],
        value: 'off',
      });
      expect(selectFilterType.toQuery({}, context)).toBeNull();
    });

    it('range and date range', () => {
      expect(rangeFilterType.toQuery({ min: '10', max: '' }, filter())).toEqual({
        op: 'ge',
        path: ['level'],
        value: 10,
      });
      expect(
        dateRangeFilterType.toQuery(
          { after: '2026-01-01T00:00:00.000Z', before: '2026-02-01T00:00:00.000Z' },
          filter()
        )
      ).toEqual({
        op: 'and',
        nodes: [
          { op: 'ge', path: ['level', 'date'], value: '2026-01-01T00:00:00.000Z' },
          { op: 'le', path: ['level', 'date'], value: '2026-02-01T00:00:00.000Z' },
        ],
      });
    });

    it('text takes the text literally: * is not a wildcard there', () => {
      expect(textFilterType.toQuery({ contains: 'a*b' }, filter())).toEqual({
        op: 'eq',
        path: ['level'],
        value: '*ab*',
      });
      expect(textFilterType.toQuery({ contains: ' * ' }, filter())).toBeNull();
    });
  });
});
