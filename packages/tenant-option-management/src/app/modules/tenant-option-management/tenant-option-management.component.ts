import { Component, inject, type OnInit, ChangeDetectionStrategy } from '@angular/core';
import {
  type ActionControl,
  AlertService,
  BuiltInActionType,
  type Column,
  type ColumnDataType,
  CoreModule,
  FormsModule,
  ModalService,
  type Pagination,
  type Row,
  Status,
} from '@c8y/ngx-components';
import { gettext } from '@c8y/ngx-components/gettext';
import { TranslateService } from '@ngx-translate/core';
import { take } from 'rxjs/operators';
import { BsModalService } from 'ngx-bootstrap/modal';
import { AddOptionModalComponent } from './add-option/add-option-modal.component';
import { TenantOptionManagementService } from './tenant-option-management.service';
import { ImportOptionModalComponent } from './import-option/import-option-modal.component';
import { ExportModalComponent } from './export-modal/export-modal.component';
import { FileImportModalComponent } from './file-import-modal/file-import-modal.component';
import { type TenantOptionRow } from './tenant-option-management.model';
import { ButtonsModule } from 'ngx-bootstrap/buttons';

@Component({
  templateUrl: './tenant-option-management.component.html',
  styleUrls: ['./tenant-option-management.component.less'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    CoreModule,
    FormsModule,
    ButtonsModule,
    AddOptionModalComponent,
    ImportOptionModalComponent,
    FileImportModalComponent,
    ExportModalComponent,
  ],
})
export class TenantOptionManagementComponent implements OnInit {
  columns: Column[];
  rows: (Row | TenantOptionRow)[] = [];

  pagination: Pagination = {
    pageSize: 30,
    currentPage: 1,
  };

  actionControls: ActionControl[] = [
    {
      type: BuiltInActionType.Edit,
      callback: (row: TenantOptionRow) => this.onEditRow(row),
    },
    {
      type: BuiltInActionType.Delete,
      callback: (row: TenantOptionRow) => void this.onDeleteRow(row),
    },
  ];

  isLoading = false;

  private optionsManagement = inject(TenantOptionManagementService);
  private bsModalService = inject(BsModalService);
  protected modal = inject(ModalService);
  protected translateService = inject(TranslateService);
  private alertService = inject(AlertService);

  constructor() {
    this.columns = this.getDefaultColumns();
  }

  ngOnInit(): void {
    void this.reload();
  }

  async reload() {
    this.isLoading = true;

    try {
      const allOptions = this.optionsManagement.getAllOptions();

      const config = await this.optionsManagement.getConfiguration();

      this.rows = config.options.map((o) => ({ id: `${o.category}-${o.key}`, ...o }));
      const options = await allOptions;

      for (const r of this.rows) {
        r.value = options.find((o) => o.id === r.id)?.value;
      }
    } catch {
      this.rows = [];
    } finally {
      this.isLoading = false;
    }
  }

  getDefaultColumns(): Column[] {
    return [
      {
        header: 'Category',
        name: 'category',
        path: 'category',
        filterable: true,
        dataType: 'text-short' as ColumnDataType,
      },
      {
        header: 'Key',
        name: 'key',
        path: 'key',
        filterable: true,
        dataType: 'text-short' as ColumnDataType,
      },
      {
        header: 'Content',
        name: 'content',
        path: 'value',
        filterable: true,
        dataType: 'text-long' as ColumnDataType,
      },
      {
        header: 'Last updated',
        name: 'lastUpdated',
        path: 'lastUpdated',
        filterable: true,
        dataType: 'text-short' as ColumnDataType,
      },
      {
        header: 'Owner',
        name: 'user',
        path: 'user',
        filterable: true,
        dataType: 'text-short' as ColumnDataType,
      },
    ];
  }

  openAddModal(row?: TenantOptionRow) {
    const modalRef = this.bsModalService.show(AddOptionModalComponent, { class: 'modal-lg' });

    const content = modalRef.content;

    if (!content) {
      return;
    }

    content.ids = this.rows.map((r) => r.id);

    if (row) {
      content.setOption(row);
    }

    content.closeSubject.pipe(take(1)).subscribe((option) => {
      if (option) {
        const index = this.rows.findIndex((r) => r.id === option.id);

        if (index !== -1) {
          this.rows[index] = option;
        } else {
          this.rows.push(option);
        }
        this.rows = [...this.rows]; // trigger binding
      }
    });
  }

  openImportFromFileModal() {
    const modalRef = this.bsModalService.show(FileImportModalComponent, { class: 'modal-lg' });

    modalRef.content?.closeSubject.pipe(take(1)).subscribe(() => {
      void this.reload();
    });
  }

  openAllowListModal() {
    const modalRef = this.bsModalService.show(ImportOptionModalComponent, { class: 'modal-lg' });

    modalRef.content?.closeSubject.pipe(take(1)).subscribe((rows) => {
      if (rows && rows.length) {
        const existingIds = new Set(this.rows.map((r) => r.id));
        const newRows = rows.filter((row) => !existingIds.has(row.id));

        this.rows = [...this.rows, ...newRows]; // trigger binding
      }
    });
  }

  openExportModal() {
    const modalRef = this.bsModalService.show(ExportModalComponent, { class: 'modal-lg' });

    modalRef.content?.closeSubject.pipe(take(1)).subscribe();
  }

  onEditRow(row: TenantOptionRow): void {
    this.openAddModal(row);
  }

  async onDeleteRow(row: TenantOptionRow) {
    try {
      await this.modal.confirm(
        gettext('Delete Tenant Option'),
        this.translateService.instant(
          gettext(
            `You are about to delete Tenant Option with Category "{{ category }}" and Key "{{ key }}". Do you want to proceed?`
          ),
          { category: row.category, key: row.key }
        ) as string,
        Status.DANGER,
        { ok: gettext('Delete'), cancel: gettext('Cancel') }
      );
    } catch {
      // `confirm()` rejects when the user cancels — that is not an error.
      return;
    }

    try {
      await this.optionsManagement.deleteOption(row);
      this.rows = this.rows.filter((r) => r.category !== row.category || r.key !== row.key);
    } catch (error) {
      this.alertService.danger(gettext('Could not delete the tenant option.'), error as string);
    }
  }
}
