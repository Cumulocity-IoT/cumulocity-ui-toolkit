import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type IManagedObject, InventoryService } from '@c8y/client';
import { MyLayer, type QueryLayerConfig } from '../layered-map-widget.model';
import { firstValueFrom } from 'rxjs';
import { SourceIdPollingService, type SourceNames } from './source-id-polling.service';

/** Concrete subclass so the shared delta logic can be exercised directly. */
@Injectable()
class TestPollingService extends SourceIdPollingService {
  sources: SourceNames = new Map();

  protected fetchMatchingSourceIds(): Promise<SourceNames> {
    return Promise.resolve(this.sources);
  }

  /** Exposes the protected diff for assertions. */
  diff(sources: SourceNames | Set<string>, layer: MyLayer) {
    return this.toPollingDelta(
      sources instanceof Map ? sources : new Map([...sources].map((id) => [id, undefined])),
      layer
    );
  }

  /** The polling itself, ticking every millisecond. */
  poll(layer: MyLayer) {
    return this.createPollingFor(layer, 1);
  }
}

function makeLayer(deviceIds: string[], names: Record<string, string> = {}): MyLayer {
  const layer = new MyLayer();

  layer.devices = [...deviceIds];
  layer.config = { type: 'Alarm' } as QueryLayerConfig;
  Object.entries(names).forEach(([id, name]) => layer.names.set(id, name));

  return layer;
}

function sourcesNamed(names: Record<string, string | undefined>): SourceNames {
  return new Map(Object.entries(names));
}

function mo(id: string): IManagedObject {
  return { id } as IManagedObject;
}

describe('SourceIdPollingService', () => {
  let list: jasmine.Spy;
  let service: TestPollingService;

  beforeEach(() => {
    list = jasmine
      .createSpy('list')
      .and.callFake(({ ids }: { ids: string }) =>
        Promise.resolve({ data: ids.split(',').map(mo), paging: undefined })
      );
    TestBed.configureTestingModule({
      providers: [TestPollingService, { provide: InventoryService, useValue: { list } }],
    });
    service = TestBed.inject(TestPollingService);
  });

  describe('toPollingDelta()', () => {
    it('adds sources the layer does not have yet', async () => {
      const delta = await service.diff(new Set(['a', 'b']), makeLayer(['a']));

      expect(delta.add.map((m) => m.id)).toEqual(['b']);
      expect(delta.remove).toEqual([]);
    });

    it('removes layer members that no longer match', async () => {
      const delta = await service.diff(new Set(['a']), makeLayer(['a', 'stale']));

      expect(delta.add).toEqual([]);
      expect(delta.remove).toEqual(['stale']);
    });

    it('reports both additions and removals in one delta', async () => {
      const delta = await service.diff(new Set(['new']), makeLayer(['old']));

      expect(delta.add.map((m) => m.id)).toEqual(['new']);
      expect(delta.remove).toEqual(['old']);
    });

    it('produces an empty delta when nothing changed', async () => {
      const delta = await service.diff(new Set(['a', 'b']), makeLayer(['a', 'b']));

      expect(delta.add).toEqual([]);
      expect(delta.remove).toEqual([]);
      // No ids to resolve means no inventory request.
      expect(list).not.toHaveBeenCalled();
    });

    it('does not request the inventory when there is nothing to add', async () => {
      await service.diff(new Set([]), makeLayer(['gone']));

      expect(list).not.toHaveBeenCalled();
    });

    it('resolves only positioned managed objects', async () => {
      await service.diff(new Set(['a']), makeLayer([]));

      expect(list).toHaveBeenCalledWith(
        jasmine.objectContaining({ fragmentType: 'c8y_Position', withChildren: false })
      );
    });
  });

  describe('renamed members', () => {
    it('reports a member whose source name changed, without an inventory request', async () => {
      const layer = makeLayer(['a', 'b'], { a: 'Pump 1', b: 'Pump 2' });

      const delta = await service.diff(sourcesNamed({ a: 'Pump A', b: 'Pump 2' }), layer);

      expect(delta.renamed).toEqual([{ id: 'a', name: 'Pump A' }]);
      expect(list).not.toHaveBeenCalled();
    });

    it('reports nothing when the names are unchanged or not known', async () => {
      const layer = makeLayer(['a', 'b'], { a: 'Pump 1', b: 'Pump 2' });

      const delta = await service.diff(sourcesNamed({ a: 'Pump 1', b: undefined }), layer);

      expect(delta.renamed).toEqual([]);
    });

    it('emits a polling tick that only renames', async () => {
      const layer = makeLayer(['a'], { a: 'Pump 1' });

      service.sources = sourcesNamed({ a: 'Pump A' });

      const delta = await firstValueFrom(service.poll(layer));

      expect(delta.renamed).toEqual([{ id: 'a', name: 'Pump A' }]);
    });
  });

  describe('resolveManagedObjects() paging', () => {
    it('follows nextPage until exhausted for more than one page of ids', async () => {
      const ids = Array.from({ length: 101 }, (_, i) => `id-${i}`);
      const secondPage = { data: [mo('page-2')], paging: undefined };
      const pagingNext = jasmine.createSpy('next').and.returnValue(Promise.resolve(secondPage));

      list.and.returnValue(
        Promise.resolve({ data: [mo('page-1')], paging: { nextPage: 2, next: pagingNext } })
      );

      const delta = await service.diff(new Set(ids), makeLayer([]));

      expect(pagingNext).toHaveBeenCalled();
      expect(delta.add.map((m) => m.id)).toEqual(['page-1', 'page-2']);
    });

    it('requests a single page for up to 100 ids', async () => {
      const ids = Array.from({ length: 100 }, (_, i) => `id-${i}`);

      await service.diff(new Set(ids), makeLayer([]));

      expect(list).toHaveBeenCalledTimes(1);
      expect(list).toHaveBeenCalledWith(jasmine.objectContaining({ withTotalPages: false }));
    });
  });
});
