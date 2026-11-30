import { TestBed } from '@angular/core/testing';
import { type IManagedObject, InventoryService } from '@c8y/client';
import { MyLayer } from '../layered-map-widget.model';
import { InventoryPollingService } from './inventory-polling.service';

function mo(id: string, name?: string): IManagedObject {
  return { id, ...(name === undefined ? {} : { name }) } as IManagedObject;
}

describe('InventoryPollingService', () => {
  let service: InventoryPollingService;
  let layer: MyLayer;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [InventoryPollingService, { provide: InventoryService, useValue: {} }],
    });
    service = TestBed.inject(InventoryPollingService);
    layer = new MyLayer();
    layer.devices = ['a', 'b'];
    layer.names.set('a', 'Pump 1');
    layer.names.set('b', 'Pump 2');
  });

  it('adds and removes members', () => {
    const delta = service.toDelta([mo('a', 'Pump 1'), mo('c', 'Pump 3')], layer);

    expect(delta.add.map((m) => m.id)).toEqual(['c']);
    expect(delta.remove).toEqual(['b']);
  });

  it('reports a member whose name changed', () => {
    const delta = service.toDelta([mo('a', 'Pump A'), mo('b', 'Pump 2')], layer);

    expect(delta.add).toEqual([]);
    expect(delta.remove).toEqual([]);
    expect(delta.renamed).toEqual([{ id: 'a', name: 'Pump A' }]);
  });

  it('reports nothing for unchanged names or a managed object without a name', () => {
    const delta = service.toDelta([mo('a', 'Pump 1'), mo('b')], layer);

    expect(delta.renamed).toEqual([]);
  });
});
