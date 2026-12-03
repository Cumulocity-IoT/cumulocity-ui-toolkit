import { TestBed } from '@angular/core/testing';
import type { IManagedObject } from '@c8y/client';
import { Map as LeafletMap, type Marker } from 'leaflet';
import { MyLayer, type QueryLayerConfig } from '../layered-map-widget.model';
import { LayerService } from './layer.service';
import { PopUpService } from './popup.service';
import { QueryLayerService } from './query-layer.service';

function device(id: string, name?: string): IManagedObject {
  return {
    id,
    ...(name === undefined ? {} : { name }),
    c8y_Position: { lat: 51, lng: 6 },
  } as unknown as IManagedObject;
}

describe('LayerService', () => {
  let service: LayerService;
  let layer: MyLayer;
  let map: LeafletMap;
  let container: HTMLElement;
  let inventoryResult: IManagedObject[];

  const marker = (id: string) => layer.markerCache.get(id) as Marker;
  /** The plugin's marker icon element (`data-cy="layered-map-widget--marker"`) of a device. */
  const icon = (id: string) =>
    marker(id).getElement()?.querySelector('[data-cy="layered-map-widget--marker"]') as HTMLElement;
  const alarmLayer = (color?: string) =>
    (layer.config = { ...layer.config, type: 'Alarm', color } as unknown as QueryLayerConfig);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PopUpService,
          useValue: {
            getPopup: () => ({ html: document.createElement('div'), ref: {} }),
            getPopupComponent: () => undefined,
            destroyPopup: (m: Marker) => m.unbindPopup(),
          },
        },
        {
          provide: QueryLayerService,
          useValue: {
            fetchByInventoryQuery: () => Promise.resolve(inventoryResult),
            fetchByAlarmQuery: () => Promise.resolve(inventoryResult),
          },
        },
      ],
    });
    service = TestBed.inject(LayerService);

    layer = new MyLayer();
    layer.config = {
      name: 'Pumps',
      icon: 'globe',
      color: '#ff0000',
      type: 'Inventory',
      filter: {},
    } as unknown as QueryLayerConfig;

    container = document.createElement('div');
    document.body.appendChild(container);
    map = new LeafletMap(container, { center: [51, 6], zoom: 10 });
    layer.group.addTo(map);
  });

  afterEach(() => {
    map.remove();
    container.remove();
  });

  describe('marker title (accessible name)', () => {
    it('names a new marker after its device', () => {
      service.updateManagedObjects([device('1', 'Pump 1')], layer);

      expect(marker('1').options.title).toBe('Pump 1');
      expect(marker('1').getElement()?.getAttribute('title')).toBe('Pump 1');
    });

    it('renames the existing marker when the device is renamed', () => {
      service.updateManagedObjects([device('1', 'Pump 1')], layer);
      const existing = marker('1');

      service.updateManagedObjects([device('1', 'Pump A')], layer);

      expect(marker('1')).toBe(existing);
      expect(existing.options.title).toBe('Pump A');
      expect(existing.getElement()?.getAttribute('title')).toBe('Pump A');
    });

    it('renames the markers of a layer that is loaded again (shown again after it was hidden)', async () => {
      inventoryResult = [device('1', 'Pump 1')];
      service.load(layer);
      await layer.initialLoad;
      const existing = marker('1');

      inventoryResult = [device('1', 'Pump A')];
      service.load(layer);
      await layer.initialLoad;

      expect(marker('1')).toBe(existing);
      expect(existing.getElement()?.getAttribute('title')).toBe('Pump A');
    });

    it('renames the marker of a member that polling reports renamed', () => {
      service.updatePollingDelta({ add: [device('1', 'Pump 1')], remove: [], renamed: [] }, layer);

      service.updatePollingDelta(
        { add: [], remove: [], renamed: [{ id: '1', name: 'Pump A' }] },
        layer
      );

      expect(marker('1').options.title).toBe('Pump A');
      expect(marker('1').getElement()?.getAttribute('title')).toBe('Pump A');
    });

    it('renames a marker of a layer that is not on the map, for when it is shown', () => {
      layer.group.remove();
      service.updateManagedObjects([device('1', 'Pump 1')], layer);
      service.updateManagedObjects([device('1', 'Pump A')], layer);

      layer.group.addTo(map);

      expect(marker('1').getElement()?.getAttribute('title')).toBe('Pump A');
    });
  });

  describe('device name cache', () => {
    it('forgets the name of a device that polling removed', () => {
      service.updatePollingDelta({ add: [device('1', 'Pump 1')], remove: [], renamed: [] }, layer);
      service.updatePollingDelta({ add: [], remove: ['1'], renamed: [] }, layer);

      // re-added without a name: nothing may be left over from before
      service.updatePollingDelta({ add: [device('1')], remove: [], renamed: [] }, layer);

      expect(marker('1').options.title).toBe('1');
    });

    it('forgets the names of the layers that are torn down', () => {
      service.updateManagedObjects([device('1', 'Pump 1')], layer);
      service.tearDown([layer]);

      service.updateManagedObjects([device('1')], layer);

      expect(marker('1').options.title).toBe('1');
    });

    it('keeps the name of a device another layer (another widget) still shows when one layer is torn down', () => {
      const other = Object.assign(new MyLayer(), { config: layer.config });

      service.updateManagedObjects([device('1', 'Pump 1')], layer);
      service.updateManagedObjects([device('1', 'Pump 1')], other);
      service.tearDown([layer]);

      // the other widget's markers are recreated from its coordinates (`createLayerGroup`)
      service.createLayerGroup(other);

      expect(other.markerCache.get('1')?.options.title).toBe('Pump 1');
    });

    it('keeps the names of other layers when one layer is torn down', () => {
      const other = Object.assign(new MyLayer(), { config: layer.config });

      service.updateManagedObjects([device('1', 'Pump 1')], layer);
      service.updateManagedObjects([device('2', 'Pump 2')], other);
      service.tearDown([layer]);

      service.createLayerGroup(other);

      expect(other.markerCache.get('2')?.options.title).toBe('Pump 2');
    });
  });

  describe('removed members', () => {
    it('drops the marker of a device that polling removed, so auto-center does not frame it', () => {
      service.updatePollingDelta({ add: [device('1', 'Pump 1')], remove: [], renamed: [] }, layer);
      service.updatePollingDelta({ add: [], remove: ['1'], renamed: [] }, layer);

      expect(layer.markerCache.has('1')).toBeFalse();
      expect(service.extractMinMaxBounds([layer])).toBeUndefined();
    });
  });

  describe('alarm layer markers', () => {
    const withAlarms = (id: string, status: Record<string, number>) =>
      ({ ...device(id), c8y_ActiveAlarmsStatus: status }) as IManagedObject;

    it('colors a marker by its highest alarm: the status class, with no inline color or text-primary over it', async () => {
      alarmLayer('#ff0000');
      inventoryResult = [withAlarms('1', { minor: 2, major: 1 })];
      service.load(layer);
      await layer.initialLoad;

      expect(icon('1').getAttribute('data-status')).toBe('major');
      expect(icon('1').classList).toContain('status');
      expect(icon('1').classList).toContain('major');
      expect(icon('1').classList).not.toContain('text-primary');
      expect(icon('1').style.color).toBe('');
    });

    it('keeps the layer color on a marker of an alarm layer whose device has no active alarm', async () => {
      alarmLayer('#ff0000');
      inventoryResult = [withAlarms('1', {})];
      service.load(layer);
      await layer.initialLoad;

      expect(icon('1').getAttribute('data-status')).toBe('none');
      expect(icon('1').getAttribute('data-color')).toBe('#ff0000');
    });

    it('keeps the text-primary fallback on a marker without an alarm of a layer without a color', async () => {
      alarmLayer(undefined);
      inventoryResult = [withAlarms('1', {})];
      service.load(layer);
      await layer.initialLoad;

      expect(icon('1').classList).toContain('text-primary');
      expect(icon('1').getAttribute('data-status')).toBe('none');
    });

    it('flags a device with its alarm severity when its first position arrives', () => {
      alarmLayer('#ff0000');

      service.updateManagedObjects([withAlarms('1', { critical: 1 })], layer);

      expect(icon('1').getAttribute('data-status')).toBe('critical');
      expect(icon('1').classList).toContain('critical');
    });
  });
});
