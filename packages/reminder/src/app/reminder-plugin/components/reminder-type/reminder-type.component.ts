import { Component, computed, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { CoreModule } from '@c8y/ngx-components';
import { type Reminder, type ReminderType } from '../../models/reminder.model';
import { ReminderService } from '../../services/reminder.service';

@Component({
  selector: 'c8y-reminder-type',
  templateUrl: './reminder-type.component.html',
  styleUrl: './reminder-type.component.less',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CoreModule],
})
export class ReminderTypeComponent {
  private reminderService = inject(ReminderService);

  readonly reminder = input<Reminder | undefined>();
  readonly id = input<ReminderType['id'] | undefined>();

  /** Derived from the inputs, so no effect and no field to keep in sync. */
  readonly type = computed<ReminderType | undefined>(() => {
    const id = this.id() ?? this.reminder()?.reminderType;

    if (id == null) {
      return undefined;
    }

    return { id, name: this.reminderService.getReminderTypeName(id) };
  });
}
