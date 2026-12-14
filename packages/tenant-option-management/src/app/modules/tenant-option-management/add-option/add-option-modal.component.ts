import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { type ITenantOption } from '@c8y/client';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { Subject } from 'rxjs';
import { TenantOptionManagementService } from '../tenant-option-management.service';
import { type TenantOptionRow } from '../tenant-option-management.model';
import { CoreModule } from '@c8y/ngx-components';
import { EditorComponent } from '@c8y/ngx-components/editor';
import { gettext } from '@c8y/ngx-components/gettext';
import { TranslateService } from '@ngx-translate/core';
import { type ModalTab } from '~models/modal-tab.model';

type Tab = ModalTab<'text' | 'json'>;

@Component({
  templateUrl: './add-option-modal.component.html',
  styleUrls: ['./add-option-modal.component.less'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CoreModule, EditorComponent],
})
export class AddOptionModalComponent {
  closeSubject: Subject<TenantOptionRow | undefined> = new Subject();

  option: ITenantOption | TenantOptionRow = {
    key: '',
    category: '',
    value: '',
  };

  tabs: Tab[] = [
    {
      id: 'text',
      label: 'Text',
      icon: 'text',
      active: true,
    },
    {
      id: 'json',
      label: 'JSON',
      icon: 'json',
      active: false,
    },
  ];

  currentTab: Tab['id'] = this.tabs.find((t) => t.active)?.id ?? this.tabs[0].id;

  /** The text of the JSON editor; `option.value` takes it over while it is valid JSON. */
  jsonText = '';
  jsonErrorMessage?: string;
  isEditing = false;
  ids: string[] = [];
  showConflictError = false;

  isLoading = false;
  apiError?: string;

  private modal = inject(BsModalRef);
  private optionsService = inject(TenantOptionManagementService);
  private translateService = inject(TranslateService);

  /** Monaco options of the Web SDK editor (`c8y-editor`). */
  readonly editorOptions: EditorComponent['editorOptions'] = {
    language: 'json',
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    ariaLabel: this.translateService.instant(gettext('Value (JSON)')) as string,
  };

  setOption(row: TenantOptionRow) {
    this.isEditing = true;
    this.option = row;
    let tabId: 'text' | 'json' = 'json';

    try {
      // boolean values and numberic values should be handled as text
      const value = this.option.value ?? '';

      if (this.isBooleanValue(value) || this.isNumberValue(value)) {
        throw new Error('Not valid JSON!');
      }

      this.jsonText = JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      tabId = 'text';
    }

    this.tabs.map((t) => {
      t.active = t.id === tabId;
    });
    this.currentTab = tabId;
  }

  changeTab(tabId: Tab['id']): void {
    this.tabs.map((t) => {
      t.active = t.id === tabId;
    });
    this.currentTab = tabId;
    this.option.value = '';
    this.jsonText = '';

    this.jsonErrorMessage = undefined;
  }

  onJSONChange(text: string) {
    this.jsonText = text;

    try {
      JSON.parse(text);
      this.option.value = text;
      this.jsonErrorMessage = '';
    } catch {
      this.jsonErrorMessage = this.translateService.instant(gettext('No valid JSON!')) as string;
    }
  }

  validateExistence() {
    if (!this.isEditing && this.option.category && this.option.key) {
      const id = `${this.option.category}-${this.option.key}`;

      this.showConflictError = this.ids.includes(id);
    }
  }

  async save() {
    try {
      this.isLoading = true;
      delete this.apiError;
      let row: TenantOptionRow;

      if (this.isEditing) {
        row = await this.optionsService.updateOption(this.option as TenantOptionRow);
      } else {
        row = await this.optionsService.addOption(this.option);
      }
      this.closeSubject.next(row);
      this.modal.hide();
    } catch (e) {
      if (typeof e === 'string') {
        this.apiError = e;
      } else if (typeof e === 'object') {
        this.apiError = JSON.stringify(e);
      }
    } finally {
      this.isLoading = false;
    }
  }

  close() {
    this.closeSubject.next(undefined);
    this.modal.hide();
  }

  private isBooleanValue(value: string): boolean {
    return ['true', 'false'].includes(value.toLowerCase());
  }

  private isNumberValue(value: string): boolean {
    return !isNaN(Number(value));
  }
}
