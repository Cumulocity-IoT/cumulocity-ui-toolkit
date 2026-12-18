import { Component, inject, type OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FavoritesManagerService } from './favorites-manager.service';
import { type IManagedObject } from '@c8y/client';
import { type Column, CoreModule, type Pagination } from '@c8y/ngx-components';
import { NameDeviceGridColumn, SystemIdDeviceGridColumn } from '@c8y/ngx-components/device-grid';
import { AlarmsWithoutHelpDeviceGridColumn } from './columns/alarms.device-grid-column';
import { StatusExtendedDeviceGridColumn } from './columns/status-extended.device-grid-column';
import { ObjectTypeColumn } from './columns/object-type.grid-column';
import { TypeColumn } from './columns/type.grid-column';

@Component({
  selector: 'c8y-favorites-manager',
  templateUrl: 'favorites-manager.component.html',
  standalone: true,
  imports: [CoreModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [FavoritesManagerService],
})
export class FavoritesManagerComponent implements OnInit {
  readonly PAGINATION: Pagination = {
    pageSize: 50,
    currentPage: 1,
  };

  readonly COLUMNS: Column[] = [
    new StatusExtendedDeviceGridColumn(),
    new NameDeviceGridColumn(),
    new SystemIdDeviceGridColumn(),
    new TypeColumn(),
    new AlarmsWithoutHelpDeviceGridColumn(),
    new ObjectTypeColumn(),
  ];

  managedObjects: IManagedObject[] = [];

  protected favoritesManagerService = inject(FavoritesManagerService);

  ngOnInit() {
    void this.favoritesManagerService.initFavorites();
  }
}
