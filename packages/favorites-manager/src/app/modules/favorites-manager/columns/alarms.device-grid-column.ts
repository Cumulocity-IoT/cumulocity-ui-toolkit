import { AlarmsDeviceGridColumn } from '@c8y/ngx-components/device-grid';

/**
 * The platform's alarms column without its header cell renderer: that renderer adds a help button,
 * which the data grid places inside its own header button (a control nested in a control).
 * The header shows the plain "Alarms" text; the grid's own header button still opens the filter,
 * and its sort button stays next to it.
 */
export class AlarmsWithoutHelpDeviceGridColumn extends AlarmsDeviceGridColumn {
  constructor() {
    super();

    this.headerCellRendererComponent = undefined;
  }
}
