import { CommonModule } from '@angular/common';
import {
  Component,
  inject,
  Input,
  type OnInit,
  ChangeDetectionStrategy,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { type IMeasurement, type IMeasurementValue, MeasurementService } from '@c8y/client';
import { AlertService, CoreModule } from '@c8y/ngx-components';
import { gettext } from '@c8y/ngx-components/gettext';
import { TranslateService } from '@ngx-translate/core';
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echartsCore from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { sortBy } from 'lodash';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import moment from 'moment';
import { ENERGY_CONSUMPTION_WIDGET__DATE_RANGE } from '../../models/energy-consumption-widget.const';
import {
  type EnergyConsumptionWidgetConfig,
  EnergyWidgetDateDisplayMode,
} from '../../models/energy-consumption-widget.model';

interface MomentManipulation {
  amount: number;
  unit: string;
}

interface RawChartData {
  label: string;
  value: number;
}

interface StrippedResultPaging {
  filter: {
    dateTo: string;
  };
}

interface MeasurementSeries {
  [series: string]: IMeasurementValue;
}

echartsCore.use([BarChart, GridComponent, TooltipComponent, SVGRenderer]);

/** Below this height (px) the value axis has no labels. */
const SHORT_CHART_HEIGHT = 160;

@Component({
  selector: 'c8y-energy-consumption-widget',
  templateUrl: './energy-consumption-widget.component.html',
  styleUrl: './energy-consumption-widget.component.scss',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, CoreModule, NgxEchartsDirective],
  providers: [provideEchartsCore({ echarts: echartsCore })],
})
export class EnergyConsumptionWidgetComponent implements OnInit {
  private measurementService = inject(MeasurementService);
  private alertService = inject(AlertService);
  private translateService = inject(TranslateService);

  @Input() config!: EnergyConsumptionWidgetConfig;

  readonly dateRangeSelect = ENERGY_CONSUMPTION_WIDGET__DATE_RANGE;

  /** Signals: the data arrives after an await, and the view must follow without a change-detection nudge. */
  protected readonly loading = signal(true);
  protected readonly chartOptions = signal<EChartsOption>({});
  /** SVG, not canvas: bars, axes and labels stay sharp at any pixel density and zoom level. */
  protected readonly initOpts = { renderer: 'svg' } as const;
  dateRange!: string;

  private measurements: IMeasurement[] = [];
  private milestones?: string[];
  private unit?: string;

  ngOnInit(): void {
    this.dateRange = this.config.defaultRange;
    void this.fetchData();
  }

  reload(): void {
    void this.fetchData();
  }

  private async fetchData(dateRange = this.dateRange): Promise<void> {
    this.loading.set(true);
    this.milestones = this.generateMilestones(dateRange);

    try {
      // TODO fetch data point - needed?
      // TODO if events: fetch events
      this.measurements = await this.loadMeasurements();
      this.chartOptions.set(this.toChartOptions(this.digestMeasurements()));
    } catch (error) {
      // Without this the widget would sit in its loading state indefinitely.
      this.alertService.danger(
        this.translateService.instant(gettext('Could not load the measurements.')) as string,
        error as string
      );
    } finally {
      this.loading.set(false);
    }
  }

  // add date param
  private async loadMeasurements(milestones = this.milestones): Promise<IMeasurement[]> {
    const promises: Promise<IMeasurement>[] = [];

    milestones?.forEach((milestone) => {
      promises.push(this.loadSingleMeasurement(milestone));
    });

    const measurements = await Promise.all(promises);

    // Remove empty and sort by date
    return sortBy(
      measurements.filter((m) => m !== undefined),
      (m) => new Date(m.milestone as string)
    );
  }

  private async loadSingleMeasurement(date: string): Promise<IMeasurement> {
    const response = await this.measurementService.list({
      source: this.config.device.id,
      pageSize: 1,
      type: this.config.type,
      withTotalPages: false,
      dateFrom: new Date(0).toISOString(),
      dateTo: date,
      revert: true,
    });

    const measurement = response.data[0];

    if (measurement) {
      measurement.milestone = (response.paging as unknown as StrippedResultPaging).filter?.dateTo;
    }

    return measurement;
  }

  /**
   * Converts raw IMeasurements into labelled chart data points.
   * The first measurement is skipped in DELTA mode because it has no predecessor;
   * the `unit` field is extracted from each measurement and cached for the axis label.
   */
  private digestMeasurements(measurements = this.measurements): RawChartData[] {
    const rawData: RawChartData[] = [];

    measurements.forEach((measurement, index) => {
      if (index > 0) {
        rawData.push({
          label: this.generateLabel(measurement),
          value: this.calcValue(measurement, index),
        });
      }

      this.unit = this.getUnitFromMeasurement(measurement) || this.unit;
    });

    return rawData;
  }

  private toChartOptions(rawChartData: RawChartData[]): EChartsOption {
    const color = this.config.barColor || this.getBackgroundColorFallback() || undefined;
    const format = new Intl.NumberFormat(undefined, {
      maximumFractionDigits: this.fractionDigits(),
    });

    return {
      grid: { top: 16, right: 8, bottom: 8, left: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        // the tile hides what overflows it; on the body the tooltip can leave a small tile
        appendTo: 'body',
        valueFormatter: (value) => `${format.format(Number(value))} ${this.unit ?? ''}`.trim(),
      },
      xAxis: {
        type: 'category',
        data: rawChartData.map((d) => d.label),
        axisLabel: { hideOverlap: true },
      },
      // without beginAtZero the axis follows the values, as the bars of a meter reading differ little
      yAxis: { type: 'value', scale: !this.config.beginAtZero, axisLabel: { hideOverlap: true } },
      series: [{ type: 'bar', data: rawChartData.map((d) => d.value), itemStyle: { color } }],
      // ECharts applies this by the size of the chart, again on every resize of the tile, and clears
      // `media` on the object it is given: every load builds new options. On a resize it merges only
      // the rules that match, and nothing undoes one that no longer does: the first rule sets back
      // what the second changes. At the limit the later one wins.
      media: [
        {
          query: { minHeight: SHORT_CHART_HEIGHT },
          option: { grid: { top: 16, bottom: 8 }, yAxis: { axisLabel: { show: true } } },
        },
        {
          // a short tile has no room for value labels: ECharts keeps its rounded steps (0, 5, 10, 15)
          // and prints them over each other. The grid lines stay; the tooltip shows each value.
          query: { maxHeight: SHORT_CHART_HEIGHT },
          option: { grid: { top: 8, bottom: 8 }, yAxis: { axisLabel: { show: false } } },
        },
      ],
    };
  }

  /**
   * `config.digits` as Intl takes it: 0–100 fraction digits, anything else throws a RangeError.
   * A negative digit count rounds the values to tens, hundreds, … ({@link roundValue}): they have
   * no decimals to show. Without a number, Intl's default applies.
   */
  private fractionDigits(): number | undefined {
    const digits = Number(this.config.digits);

    return Number.isFinite(digits) ? Math.min(100, Math.max(0, Math.trunc(digits))) : undefined;
  }

  private getValueFromMeasurement(measurement: IMeasurement): number {
    return this.getMeasurementValue(measurement)?.value;
  }

  private getUnitFromMeasurement(measurement: IMeasurement): string | undefined {
    return this.getMeasurementValue(measurement)?.unit;
  }

  private getMeasurementValue(measurement: IMeasurement): IMeasurementValue {
    const series = measurement[this.config.fragment] as MeasurementSeries;

    return this.config.series ? series[this.config.series] : (series as IMeasurementValue);
  }

  /**
   * Rounds `value` to `digits` decimal places using symmetric rounding.
   * `digits` defaults to `config.digits`.
   */
  private roundValue(value: number, digits = this.config.digits): number {
    return Math.round(value * 10 ** digits) / 10 ** digits;
  }

  /**
   * Returns the chart value for one bar.
   * - In {@link EnergyWidgetDateDisplayMode.DELTA} mode (and `index > 0`) the value is
   *   the difference to the previous measurement, rounded to `config.digits`.
   * - Otherwise the raw cumulative reading is used.
   */
  private calcValue(measurement: IMeasurement, index: number): number {
    const value = this.getValueFromMeasurement(measurement);

    return index > 0 && this.config.displayMode === EnergyWidgetDateDisplayMode.DELTA
      ? this.roundValue(value - this.getValueFromMeasurement(this.measurements[index - 1]))
      : this.roundValue(value);
  }

  /**
   * Generates `range.amount + 1` ISO-string timestamps — one for "now" plus one
   * boundary date per bar.  Dates are snapped to the start of their period
   * (midnight for days/weeks/months, top of the hour for hours).
   *
   * @param dateRange - A space-separated string such as `"7 days"` or `"12 months"`.
   * @param startOfWeek - Day-of-week index for the first day (1 = Monday, default).
   */
  private generateMilestones(dateRange = this.dateRange, startOfWeek = 1): string[] {
    // TODO make start of week configurable
    const range = this.getDurationFromRange(dateRange);

    const milestones: string[] = [new Date().toISOString()];

    for (let i = 0; i < range.amount; i++) {
      const d = new Date();

      switch (range.unit) {
        case 'minutes':
        case 'hours':
          d.setHours(d.getHours() - i, 1);
          d.setMinutes(0, 0, 0); // normalize time
          break;
        case 'months':
          d.setMonth(d.getMonth() - i, 1); // set to the 1st of the month
          d.setHours(0, 0, 0, 0); // normalize
          break;
        case 'weeks':
          // back to the start of the week: on a Sunday that is six days back, not tomorrow
          d.setDate(d.getDate() - i * 7 - this.daysIntoWeek(d.getDay(), startOfWeek));
          d.setHours(0, 0, 0, 0);
          break;
        case 'days':
          d.setDate(d.getDate() - i);
          d.setHours(0, 0, 0, 0);
          break;
      }

      milestones.push(d.toISOString());
    }

    milestones.reverse();

    return milestones;
  }

  /**
   * Parses a range string such as `"7 days"` or `"12 months"` into an
   * `{ amount, unit }` tuple consumed by {@link generateMilestones} and
   * {@link generateLabel}.
   */
  private getDurationFromRange(dateRange = this.dateRange): MomentManipulation {
    const range = dateRange.split(' ');

    return { amount: parseInt(range[0]), unit: range[1] };
  }

  /** Days since the start of the week, 0–6, for a day of the week as `Date.getDay()` counts it. */
  private daysIntoWeek(day: number, startOfWeek: number): number {
    return (day - startOfWeek + 7) % 7;
  }

  private getBackgroundColorFallback(): string {
    return window.getComputedStyle(document.documentElement).getPropertyValue('--brand-light');
  }

  /**
   * Derives a human-readable axis label for one bar from its milestone timestamp
   * and the current date range unit:
   * - `months`  → `"Jan 24"`
   * - `weeks`   → `"01. - 07. Jan"`
   * - `hours`   → `"14:00"`
   * - `days`    → `"01. Jan"`
   *
   * Note: the milestone stored on each measurement is the *end* of the period,
   * so the label subtracts one unit to represent the correct period.
   */
  private generateLabel(
    measurement: IMeasurement,
    dateRange = this.dateRange,
    startOfWeek = 1
  ): string {
    const { unit } = this.getDurationFromRange(dateRange);
    const date = moment(measurement.milestone as string);
    let start: moment.Moment;
    let end: moment.Moment;

    switch (unit) {
      case 'months':
        if (date.get('h') === 0) date.subtract(1, 'month');

        return date.format('MMM YY');

      case 'weeks':
        // a week boundary is the start of a week at midnight; "now" on that day is the current week
        if (date.get('day') === startOfWeek && date.get('h') === 0 && date.get('m') === 0) {
          start = date.clone().subtract(7, 'days');
          end = date.subtract(1, 'day');
        } else {
          start = date.clone().subtract(this.daysIntoWeek(date.get('day'), startOfWeek), 'days');
          end = date;
        }

        return `${start.format('DD.')} - ${end.format('DD. MMM')}`;

      case 'hours':
        if (date.get('m') === 0) date.subtract(1, 'hour');

        return date.format('HH:mm');

      case 'days':
      default:
        if (date.get('h') === 0) date.subtract(1, 'day');

        return date.format('DD. MMM');
    }
  }
}
