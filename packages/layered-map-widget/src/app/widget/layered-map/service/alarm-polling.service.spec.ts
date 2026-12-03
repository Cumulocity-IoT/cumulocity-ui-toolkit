import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { AlarmService, EventService, type IManagedObject, InventoryService } from '@c8y/client';
import { MyLayer, type PollingDelta, type QueryLayerConfig } from '../layered-map-widget.model';
import { AlarmPollingService } from './alarm-polling.service';
import { EventPollingService } from './event-polling.service';

const page = (sourceIds: string[]) => ({
  data: sourceIds.map((id) => ({ source: { id, name: `Device ${id}` } })),
  paging: undefined,
});

function makeLayer(type: 'Alarm' | 'Event'): MyLayer {
  const layer = new MyLayer();

  layer.config = { type, filter: {} } as unknown as QueryLayerConfig;

  return layer;
}

describe('AlarmPollingService / EventPollingService polling', () => {
  let alarmList: jasmine.Spy;
  let eventList: jasmine.Spy;

  beforeEach(() => {
    alarmList = jasmine.createSpy('alarm.list');
    eventList = jasmine.createSpy('event.list');
    TestBed.configureTestingModule({
      providers: [
        AlarmPollingService,
        EventPollingService,
        { provide: AlarmService, useValue: { list: alarmList } },
        { provide: EventService, useValue: { list: eventList } },
        {
          provide: InventoryService,
          useValue: {
            list: ({ ids }: { ids: string }) =>
              Promise.resolve({
                data: ids.split(',').map((id) => ({ id }) as IManagedObject),
                paging: undefined,
              }),
          },
        },
      ],
    });
  });

  it('does not start a second alarm query while the previous one is still running (slow server)', fakeAsync(() => {
    let answer!: (value: unknown) => void;

    alarmList.and.returnValue(new Promise((resolve) => (answer = resolve)));
    const deltas: PollingDelta[] = [];
    const sub = TestBed.inject(AlarmPollingService)
      .createPolling$(makeLayer('Alarm'), 1000)
      .subscribe((delta) => deltas.push(delta));

    tick(1000);
    tick(1000);

    expect(alarmList).toHaveBeenCalledTimes(1);

    answer(page(['1']));
    tick();

    expect(deltas.length).toBe(1);
    expect(deltas[0].add.map((mo) => mo.id)).toEqual(['1']);
    sub.unsubscribe();
  }));

  for (const [type, service, list] of [
    ['Alarm', AlarmPollingService, () => alarmList],
    ['Event', EventPollingService, () => eventList],
  ] as const) {
    it(`keeps polling the ${type.toLowerCase()}s after a failed request`, fakeAsync(() => {
      list().and.callFake(() =>
        list().calls.count() === 1 ? Promise.reject(new Error('503')) : Promise.resolve(page(['1']))
      );
      const deltas: PollingDelta[] = [];
      const sub = TestBed.inject<AlarmPollingService | EventPollingService>(service)
        .createPolling$(makeLayer(type), 1000)
        .subscribe((delta) => deltas.push(delta));

      tick(1000);
      expect(deltas.length).toBe(0);

      tick(1000);

      expect(list()).toHaveBeenCalledTimes(2);
      expect(deltas.length).toBe(1);
      expect(deltas[0].add.length).toBe(1);
      sub.unsubscribe();
    }));
  }

  // An alarm's or event's `source.name` may be the name stored with it, not the device's current one: a renamed
  // device would then flip between both names with every tick. Names come from the inventory only.
  for (const type of ['Alarm', 'Event'] as const) {
    it(`does not rename a member from the ${type.toLowerCase()}s' source name`, fakeAsync(() => {
      const list = type === 'Alarm' ? alarmList : eventList;
      const layer = makeLayer(type);

      layer.devices = ['a'];
      layer.names.set('a', 'Current name');
      list.and.returnValue(
        Promise.resolve({
          data: [{ source: { id: 'a', name: 'Name when raised' } }],
          paging: undefined,
        })
      );
      const deltas: PollingDelta[] = [];
      const service =
        type === 'Alarm'
          ? TestBed.inject(AlarmPollingService)
          : TestBed.inject(EventPollingService);
      const sub = service.createPolling$(layer, 1000).subscribe((delta) => deltas.push(delta));

      tick(1000);
      tick(1000);

      expect(list).toHaveBeenCalledTimes(2);
      expect(deltas.flatMap((d) => d.renamed)).toEqual([]);
      sub.unsubscribe();
    }));
  }
});
