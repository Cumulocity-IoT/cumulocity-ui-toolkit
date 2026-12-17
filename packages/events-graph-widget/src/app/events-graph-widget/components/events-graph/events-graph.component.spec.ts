import { TestBed } from '@angular/core/testing';
import { EventService } from '@c8y/client';
import { DatePipe } from '@c8y/ngx-components';
import { TranslateService } from '@ngx-translate/core';
import * as echarts from 'echarts/core';
import type { EventBar, EventStatusTrackerConfig } from '../../models/event-graph.model';
import { EventStatusTrackerService } from '../../services/events-graph.service';
import { EventGraphComponent } from './events-graph.component';

const CONFIG = {
  hours: 4,
  realtime: true,
  realtimeInterval: 30_000,
  device: { id: '1', name: 'Pump' },
  types: [{ type: 'state', values: [] }],
  scale: 0.2,
} as unknown as EventStatusTrackerConfig;

const bar = (name: string): EventBar => ({
  name,
  value: [0, 1_000, 2_000, 1_000],
  itemStyle: {},
});

type EChartsOption = Record<string, unknown>;

interface Internals {
  formatTooltip(params: unknown): string;
}

describe('EventGraphComponent', () => {
  let fetchAndPrepareEvents: jasmine.Spy;
  let component: EventGraphComponent;
  /** The options without the size-dependent media rules. */
  const baseOption = () =>
    (component.chartOptions as { baseOption?: EChartsOption }).baseOption ?? component.chartOptions;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EventGraphComponent],
      providers: [EventStatusTrackerService, { provide: EventService, useValue: {} }],
    }).overrideComponent(EventGraphComponent, {
      set: {
        imports: [],
        template: '',
        providers: [
          { provide: DatePipe, useValue: { transform: (value: unknown) => String(value) } },
          { provide: TranslateService, useValue: { instant: (key: string) => key } },
        ],
      },
    });
    fetchAndPrepareEvents = spyOn(
      TestBed.inject(EventStatusTrackerService),
      'fetchAndPrepareEvents'
    ).and.resolveTo([]);
    component = TestBed.createComponent(EventGraphComponent).componentInstance;
    component.config = CONFIG;
  });

  it('escapes event texts in the tooltip — they come from devices', async () => {
    fetchAndPrepareEvents.and.resolveTo([bar('<img src=x onerror=alert(1)>')]);
    await component.loadChartData();

    const html = (component as unknown as Internals).formatTooltip({
      seriesIndex: 0,
      dataIndex: 0,
      value: [0, 1_000, 2_000, 1_000],
    });

    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('keeps the result of the newest load when an older one answers last', async () => {
    const answers: ((bars: EventBar[]) => void)[] = [];

    fetchAndPrepareEvents.and.callFake(
      () => new Promise<EventBar[]>((resolve) => answers.push(resolve))
    );

    const older = component.loadChartData();
    const newer = component.loadChartData();

    answers[1]([bar('new')]);
    await newer;
    answers[0]([bar('old')]);
    await older;

    expect(component.series.map((series) => series.name)).toEqual(['new']);
  });

  it('leaves out event types left blank in the configuration', async () => {
    component.config = { ...CONFIG, types: [{ type: '' }, { type: 'state', values: [] }] } as never;
    await component.loadChartData();

    expect(fetchAndPrepareEvents).toHaveBeenCalledTimes(1);
    expect(fetchAndPrepareEvents.calls.mostRecent().args[3]).toEqual(
      jasmine.objectContaining({ type: 'state' })
    );
  });

  it('asks for an event type when all configured types are blank', async () => {
    component.config = { ...CONFIG, types: [{ type: '' }] } as never;
    await component.loadChartData();

    expect(component.state).toBe('no-types');
    expect(fetchAndPrepareEvents).not.toHaveBeenCalled();
  });

  it('shows the states under the cursor and clears them when the mouse leaves the chart', async () => {
    fetchAndPrepareEvents.and.resolveTo([bar('running')]);
    await component.loadChartData();
    const handlers: Record<string, (event?: unknown) => void> = {};
    const chart = {
      on: (name: string, handler: (event?: unknown) => void) => (handlers[name] = handler),
      getZr: () => ({
        on: (name: string, handler: () => void) => (handlers[`zr:${name}`] = handler),
      }),
    };

    component.onChartInit(chart as never);
    handlers['updateAxisPointer']({ axesInfo: [{ value: 1_500 }] });

    expect(component.cursor()?.states.map((lane) => lane.state)).toEqual(['running']);

    handlers['zr:globalout']();

    expect(component.cursor()).toBeNull();
  });

  describe('bar height', () => {
    /** The height of a bar drawn in a lane 40 px high. */
    function barHeight(): number | undefined {
      const values = [0, 1_000, 2_000];
      const api = {
        value: (dim: number) => values[dim],
        coord: ([time]: number[]) => [time / 10, 100],
        size: () => [0, 40],
        style: () => ({}),
      };
      const rect = component.renderItem(
        { coordSys: { x: 0, y: 0, width: 1_000, height: 1_000 } } as never,
        api as never
      ) as { shape: { height: number } } | null;

      return rect?.shape.height;
    }

    it('follows the configured scale of the lane height', () => {
      component.config = { ...CONFIG, scale: 0.5 };

      expect(barHeight()).toBe(20);
    });

    it('takes a fifth of the lane height without a configured scale', () => {
      component.config = { ...CONFIG, scale: undefined } as never;

      expect(barHeight()).toBe(8);
    });
  });

  it('draws a time axis from the start to the end of the time box', async () => {
    await component.loadChartData();

    const xAxis = baseOption().xAxis as { type: string; min: number; max: number };

    expect(xAxis.type).toBe('time');
    expect(xAxis.max - xAxis.min).toBe(4 * 3_600_000);
  });

  describe('adapting to the size of the tile', () => {
    interface Media {
      query: { maxWidth?: number; maxHeight?: number };
      option: EChartsOption;
    }
    const media = () => (component.chartOptions as { media?: Media[] }).media ?? [];

    beforeEach(() => component.loadChartData());

    it('lets the tooltip leave the tile, so a small tile does not cut it off', () => {
      const tooltip = baseOption().tooltip as { appendTo?: string };

      expect(tooltip.appendTo).toBe('body');
    });

    it('leaves out time labels that would overlap, so a narrow chart stays readable', () => {
      const xAxis = baseOption().xAxis as { axisLabel?: { hideOverlap?: boolean } };

      expect(xAxis.axisLabel?.hideOverlap).toBeTrue();
    });

    it('shortens long lane labels instead of giving them the width of the chart', () => {
      const yAxis = baseOption().yAxis as { axisLabel?: { width?: number; overflow?: string } };

      expect(yAxis.axisLabel?.overflow).toBe('truncate');
      expect(yAxis.axisLabel?.width).toBeGreaterThan(0);
    });

    it('drops the legend and the zoom slider in a short chart', () => {
      const short = media().find((m) => m.query.maxHeight !== undefined);
      const dataZoom = short?.option.dataZoom as { show?: boolean }[] | undefined;

      expect(short).withContext('a media rule for short charts').toBeDefined();
      expect((short?.option.legend as { show?: boolean })?.show).toBeFalse();
      expect(dataZoom?.[0]?.show).toBeFalse();
    });

    describe('when the tile is resized', () => {
      let host: HTMLDivElement;
      let chart: echarts.ECharts;

      /** Draws the chart options, with real ECharts, at the given size. */
      function drawAt(width: number, height: number): void {
        host = document.createElement('div');
        host.style.cssText = `width: ${width}px; height: ${height}px`;
        document.body.appendChild(host);
        chart = echarts.init(host, null, { renderer: 'svg' });
        chart.setOption(component.chartOptions);
      }

      /** Resizes the tile, as the dashboard does: ngx-echarts calls resize() on the chart. */
      function resizeTo(width: number, height: number): void {
        host.style.cssText = `width: ${width}px; height: ${height}px`;
        chart.resize();
      }

      const drawn = () =>
        chart.getOption() as {
          legend: { show?: boolean }[];
          dataZoom: { show?: boolean }[];
          yAxis: { axisLabel: { width?: number } }[];
        };

      afterEach(() => {
        chart.dispose();
        host.remove();
      });

      it('starts with legend, zoom slider and narrow lane labels in a small tile', () => {
        drawAt(300, 150);

        expect(drawn().legend[0].show).toBeFalse();
        expect(drawn().dataZoom[0].show).toBeFalse();
        expect(drawn().yAxis[0].axisLabel.width).toBeLessThan(160);
      });

      it('brings back legend, zoom slider and wide lane labels when a small tile grows', () => {
        drawAt(300, 150);
        resizeTo(800, 400);

        expect(drawn().legend[0].show).not.toBeFalse();
        expect(drawn().dataZoom[0].show).not.toBeFalse();
        expect(drawn().yAxis[0].axisLabel.width).toBe(160);
      });

      it('widens the lane labels of a short tile when it gets wider, and keeps it short', () => {
        drawAt(300, 150);
        resizeTo(800, 150);

        expect(drawn().yAxis[0].axisLabel.width).toBe(160);
        expect(drawn().legend[0].show).toBeFalse();
      });

      it('brings back the legend of a narrow tile when it gets taller, and keeps it narrow', () => {
        drawAt(300, 150);
        resizeTo(300, 400);

        expect(drawn().legend[0].show).not.toBeFalse();
        expect(drawn().yAxis[0].axisLabel.width).toBeLessThan(160);
      });
    });

    it('gives lane labels less width in a narrow chart', () => {
      const narrow = media().find((m) => m.query.maxWidth !== undefined);
      const wide = (baseOption().yAxis as { axisLabel: { width: number } }).axisLabel.width;

      expect(
        (narrow?.option.yAxis as { axisLabel?: { width?: number } })?.axisLabel?.width
      ).toBeLessThan(wide);
    });
  });

  it('pauses auto refresh with the toggle, and a manual refresh does not restart it', () => {
    const countdown = jasmine.createSpyObj('countdown', ['start', 'stop', 'reset']);

    component.countdownIntervalComponent = countdown;
    component.setAutoRefresh(false);
    component.refresh();

    expect(countdown.stop).toHaveBeenCalled();
    expect(countdown.reset).not.toHaveBeenCalled();

    component.setAutoRefresh(true);
    expect(countdown.start).toHaveBeenCalled();
  });
});
