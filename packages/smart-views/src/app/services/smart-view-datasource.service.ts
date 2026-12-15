import { Injectable, inject } from '@angular/core';
import { type ServerSideDataCallback } from '@c8y/ngx-components';
import { InventoryGridDatasourceService } from '~services/inventory-grid-datasource.service';
import { type SmartViewConfigurationData } from '../smart-views.model';

/**
 * Inventory datasource for the smart-view data grid: the shared
 * {@link InventoryGridDatasourceService} with the raw OData filter string from
 * `c8y_SmartViewConfiguration.query` as its base, combined with the column filters,
 * the search across searchable columns and the sort order on every modifier change.
 *
 * Provide it at component level together with `InventoryGridDatasourceService`, so
 * each smart-view instance gets its own copy.
 */
@Injectable()
export class SmartViewDatasourceService {
  private readonly datasource = inject(InventoryGridDatasourceService);

  /** Bound callback handed directly to `<c8y-data-grid [serverSideDataCallback]>`. */
  readonly serverSideDataCallback: ServerSideDataCallback = this.datasource.serverSideDataCallback;

  /** Initialises the datasource from a {@link SmartViewConfigurationData}. */
  configure(config: SmartViewConfigurationData): void {
    this.datasource.configure({ base: config.query, listParams: { withParents: true } });
  }
}
