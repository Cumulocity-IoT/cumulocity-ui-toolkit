import { inject, Component, ChangeDetectionStrategy } from '@angular/core';
import { CellRendererContext } from '@c8y/ngx-components';

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (context.value) {
      <span class="label label-info" [title]="context.value">{{ context.value }}</span>
    }
  `,
})
export class TypeCellRendererComponent {
  public context = inject(CellRendererContext);
}
