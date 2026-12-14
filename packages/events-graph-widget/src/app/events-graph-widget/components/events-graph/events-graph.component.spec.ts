import { TestBed } from '@angular/core/testing';
import { EventService } from '@c8y/client';
import { DatePipe } from '@c8y/ngx-components';
import { TranslateService } from '@ngx-translate/core';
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
