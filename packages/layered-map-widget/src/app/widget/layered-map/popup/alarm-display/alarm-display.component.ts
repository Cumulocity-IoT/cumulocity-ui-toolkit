import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { type IManagedObject } from '@c8y/client';
import { CoreModule } from '@c8y/ngx-components';

@Component({
  selector: 'alarm-display',
  templateUrl: './alarm-display.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CoreModule],
})
export class AlarmDisplayComponent {
  mo = input<IManagedObject>();
}
