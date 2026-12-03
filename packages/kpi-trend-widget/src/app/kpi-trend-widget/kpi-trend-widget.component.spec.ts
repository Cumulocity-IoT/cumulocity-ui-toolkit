import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { KpiTrendWidgetComponent } from './kpi-trend-widget.component';
import type { KpiTrendDataState, KpiTrendWidgetConfig } from './models/kpi-trend.model';
import {
  type KpiTrendDataParams,
  KpiTrendHistoryService,
} from './services/kpi-trend-history.service';

/** A config with one active data point of device 1. */
function configFor(series: string): KpiTrendWidgetConfig {
  return {
    datapoints: [
      {
        __active: true,
        __target: { id: '1' },
        fragment: 'c8y_Temperature',
        series,
      },
    ],
  };
}

function state(currentValue: number): KpiTrendDataState {
  return {
    currentValue,
    currentTime: new Date().toISOString(),
    sparkline: [],
    historyLoading: false,
  };
}

describe('KpiTrendWidgetComponent', () => {
  /** The stream `data$` returned per series, so a test emits on the one it wants. */
  let streams: Map<string, Subject<KpiTrendDataState>>;

  beforeEach(() => {
    streams = new Map();
    const historyService = {
      data$: (params: KpiTrendDataParams) => {
        const stream = new Subject<KpiTrendDataState>();

        streams.set(params.series, stream);

        return stream;
      },
    };

    TestBed.configureTestingModule({ imports: [KpiTrendWidgetComponent] }).overrideComponent(
      KpiTrendWidgetComponent,
      {
        set: {
          imports: [],
          template: '',
          providers: [{ provide: KpiTrendHistoryService, useValue: historyService }],
        },
      }
    );
  });

  it('stops reading the previous data point when the configuration switches to another one', () => {
    const fixture = TestBed.createComponent(KpiTrendWidgetComponent);
    const currentValue = () => fixture.componentInstance['currentValue']();

    // The config dialog's preview: the same instance gets the edited config.
    fixture.componentRef.setInput('config', configFor('A'));
    fixture.detectChanges();
    streams.get('A')!.next(state(1));
    expect(currentValue()).toBe(1);

    fixture.componentRef.setInput('config', configFor('B'));
    fixture.detectChanges();
    streams.get('B')!.next(state(2));
    expect(currentValue()).toBe(2);

    // A late measurement of the old data point must not overwrite the new one's value.
    streams.get('A')!.next(state(99));
    expect(currentValue()).toBe(2);
    expect(streams.get('A')!.observed).toBeFalse();
  });
});
