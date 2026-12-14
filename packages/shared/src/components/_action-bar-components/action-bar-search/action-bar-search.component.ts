import { effect, inject, input, output, Component, ChangeDetectionStrategy } from '@angular/core';
import {
  type IIdentified,
  type IManagedObject,
  InventoryService,
  type IResultList,
} from '@c8y/client';
import { CoreModule } from '@c8y/ngx-components';
import { map, type Observable, pipe, type UnaryFunction } from 'rxjs';

@Component({
  selector: 'ps-action-bar-search',
  templateUrl: './action-bar-search.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CoreModule],
})
export class ActionBarSearchComponent {
  placement = input<'left' | 'right'>('left');

  devices?: IResultList<IManagedObject>;
  filterPipe?: UnaryFunction<Observable<IManagedObject[]>, Observable<IManagedObject[]>>;
  pattern = '';
  selected: IIdentified = { id: undefined, name: '' };

  filter = input<object>();

  private _filter: object = {
    fragmentType: 'c8y_IsDevice',
    query: 'has(c8y_Position)',
    withTotalPages: true,
    pageSize: 10,
  };

  /** Emits `undefined` when the user clears the selection. */
  readonly selectionChange = output<IManagedObject | undefined>();

  private inventory = inject(InventoryService);

  constructor() {
    effect(() => {
      const value = this.filter();

      if (value) {
        this._filter = { ...value, withTotalPages: true, pageSize: 10 };
      }
    });
    this.loadDevices();
  }

  loadDevices() {
    void this.inventory.list(this._filter).then((devices) => (this.devices = devices));
  }

  setPipe(filterStr: string) {
    this.pattern = filterStr;
    this.filterPipe = pipe(
      map((data: IManagedObject[]) => {
        return data.filter((mo) =>
          (mo as IManagedObject & { name?: string }).name
            ?.toLowerCase()
            .includes(filterStr.toLowerCase())
        );
      })
    );
  }

  onIconClick(event: { icon: string; $event: MouseEvent }) {
    if (event.icon === 'cross-circle') {
      this.selected = { id: undefined, name: '' };
      this.selectionChange.emit(undefined);
    }
  }

  changeSelection(device: IManagedObject & { name: string }) {
    this.selected = device;
    this.setPipe('');
    this.selectionChange.emit(device);
  }
}
