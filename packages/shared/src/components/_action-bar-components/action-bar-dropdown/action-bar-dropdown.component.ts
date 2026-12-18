import { input, output, Component, ChangeDetectionStrategy } from '@angular/core';
import { CoreModule } from '@c8y/ngx-components';
import { BsDropdownModule } from 'ngx-bootstrap/dropdown';

@Component({
  selector: 'ps-action-bar-dropdown',
  templateUrl: './action-bar-dropdown.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CoreModule, BsDropdownModule],
})
export class ActionBarDropdown {
  placement = input<'left' | 'right'>('left');

  title = input<string>();

  items = input<ActionBarDropdownItem[]>([]);

  readonly selectionChange = output<ActionBarDropdownItem>();

  changeSelection(item: ActionBarDropdownItem) {
    item.selected = true;
    this.items().forEach((r) => {
      if (r !== item) r.selected = false;
    });
    this.selectionChange.emit(item);
  }
}

export interface ActionBarDropdownItem {
  label: string;
  icon: string;
  styleClass: string;
  selected: boolean;
}
