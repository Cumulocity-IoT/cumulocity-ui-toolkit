import { inject, Component, ChangeDetectionStrategy } from '@angular/core';
import { CellRendererContext, CoreModule } from '@c8y/ngx-components';

@Component({
  standalone: true,
  template: `
    @if (context.item.c8y_IsDevice) {
      <device-status [mo]="context.item"></device-status>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CoreModule],
})
export class StatusExtendedCellRendererComponent {
  public context = inject(CellRendererContext);
}
