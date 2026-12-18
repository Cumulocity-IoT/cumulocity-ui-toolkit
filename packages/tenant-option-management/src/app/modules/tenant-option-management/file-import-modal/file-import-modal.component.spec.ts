import { TestBed } from '@angular/core/testing';
import { TenantOptionsService } from '@c8y/client';
import { AlertService, ModalService } from '@c8y/ngx-components';
import { TranslateService } from '@ngx-translate/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { provideMock } from '~helpers/auto-mock.helper';
import {
  ImportStatusEnum,
  isImportableTenantOption,
  type TenantOptionImportRow,
} from '../tenant-option-management.model';
import { TenantOptionManagementService } from '../tenant-option-management.service';
import { FileImportModalComponent } from './file-import-modal.component';

function row(overrides: Partial<TenantOptionImportRow> = {}): TenantOptionImportRow {
  return {
    id: 'cat-key',
    category: 'cat',
    key: 'key',
    value: 'v',
    status: ImportStatusEnum.NEW,
    ...overrides,
  };
}

describe('FileImportModalComponent', () => {
  let component: FileImportModalComponent;
  let optionsManagement: jasmine.SpyObj<TenantOptionManagementService>;
  let alertService: jasmine.SpyObj<AlertService>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FileImportModalComponent],
      providers: [
        provideMock(TenantOptionManagementService),
        provideMock(TenantOptionsService),
        provideMock(AlertService),
        provideMock(ModalService),
        provideMock(TranslateService),
        // `BsModalRef.hide` is assigned in its constructor, so autoMock cannot see it.
        { provide: BsModalRef, useValue: { hide: jasmine.createSpy('hide') } },
      ],
    }).overrideComponent(FileImportModalComponent, { set: { imports: [], template: '' } });

    component = TestBed.createComponent(FileImportModalComponent).componentInstance;
    optionsManagement = TestBed.inject(
      TenantOptionManagementService
    ) as jasmine.SpyObj<TenantOptionManagementService>;
    alertService = TestBed.inject(AlertService) as jasmine.SpyObj<AlertService>;

    (optionsManagement.addOption as unknown as jasmine.Spy).and.resolveTo({});
    (optionsManagement.updateOption as unknown as jasmine.Spy).and.resolveTo({});
    (optionsManagement.addOptionToConfiguration as unknown as jasmine.Spy).and.resolveTo({});
    (TestBed.inject(TranslateService).instant as unknown as jasmine.Spy).and.callFake(
      (key: string) => key
    );
  });

  describe('importOrUpdateItem() status transitions', () => {
    it('moves a NEW row to ADDED via addOption', async () => {
      const item = row({ status: ImportStatusEnum.NEW });

      component.rows = [item];

      await component.importOrUpdateItem(item);

      expect(optionsManagement.addOption).toHaveBeenCalled();
      expect(component.rows[0].status).toBe(ImportStatusEnum.ADDED);
    });

    it('moves an OVERWRITE row to UPDATED via updateOption', async () => {
      const item = row({ status: ImportStatusEnum.OVERWRITE });

      component.rows = [item];

      await component.importOrUpdateItem(item);

      expect(optionsManagement.updateOption).toHaveBeenCalled();
      expect(optionsManagement.addOption).not.toHaveBeenCalled();
      expect(component.rows[0].status).toBe(ImportStatusEnum.UPDATED);
    });

    /**
     * The option itself is already written at that point, so a failure to also
     * register it in the plugin configuration must not fail the import.
     */
    it('still reports UPDATED when configuration registration fails', async () => {
      (optionsManagement.addOptionToConfiguration as unknown as jasmine.Spy).and.rejectWith(
        new Error('already exists')
      );
      const item = row({ status: ImportStatusEnum.OVERWRITE });

      component.rows = [item];

      await component.importOrUpdateItem(item);

      expect(component.rows[0].status).toBe(ImportStatusEnum.UPDATED);
    });

    it('leaves the row untouched when it is not in the list', async () => {
      component.rows = [];

      await component.importOrUpdateItem(row());

      expect(optionsManagement.addOption).not.toHaveBeenCalled();
    });
  });

  describe('import()', () => {
    it('requires at least one selected item', async () => {
      component.selectedItems = [];

      await component.import();

      expect(alertService.danger).toHaveBeenCalled();
      expect(optionsManagement.addOption).not.toHaveBeenCalled();
    });

    it('imports every selected item and clears the loading flag', async () => {
      const a = row({ id: 'a', key: 'a' });
      const b = row({ id: 'b', key: 'b' });

      component.rows = [a, b];
      component.selectedItems = [a, b];

      await component.import();

      expect(optionsManagement.addOption).toHaveBeenCalledTimes(2);
      expect(component.isLoading).toBeFalse();
      expect(alertService.success).toHaveBeenCalled();
    });
  });

  describe('onItemsSelect()', () => {
    it('selects rows directly when none of them conflict', async () => {
      const a = row({ id: 'a', status: ImportStatusEnum.NEW });

      component.rows = [a];

      await component.onItemsSelect(['a']);

      expect(component.selectedItems).toEqual([a]);
    });

    it('marks confirmed conflicts as OVERWRITE', async () => {
      const conflicting = row({ id: 'c', status: ImportStatusEnum.CONFLICT });

      component.rows = [conflicting];
      (TestBed.inject(ModalService).confirm as unknown as jasmine.Spy).and.resolveTo(true);

      await component.onItemsSelect(['c']);

      expect(component.rows[0].status).toBe(ImportStatusEnum.OVERWRITE);
      expect(component.selectedItems.map((r) => r.id)).toEqual(['c']);
    });

    it('drops conflicting rows when the overwrite is declined', async () => {
      const conflicting = row({ id: 'c', status: ImportStatusEnum.CONFLICT });
      const fresh = row({ id: 'n', status: ImportStatusEnum.NEW });

      component.rows = [conflicting, fresh];
      (TestBed.inject(ModalService).confirm as unknown as jasmine.Spy).and.resolveTo(false);

      await component.onItemsSelect(['c', 'n']);

      expect(component.selectedItems.map((r) => r.id)).toEqual(['n']);
      expect(component.rows[0].status).toBe(ImportStatusEnum.CONFLICT);
    });
  });
  describe('import() with failures', () => {
    it('imports the remaining options, marks the failed one and stays open', async () => {
      const failing = row({ id: 'cat-a', key: 'a' });
      const ok = row({ id: 'cat-b', key: 'b' });

      component.rows = [failing, ok];
      component.selectedItems = [failing, ok];
      (optionsManagement.addOption as unknown as jasmine.Spy).and.callFake(
        (option: { key: string }) =>
          option.key === 'a' ? Promise.reject(new Error('403')) : Promise.resolve({})
      );

      await component.import();

      expect(component.rows.map((r) => r.status)).toEqual([
        ImportStatusEnum.FAILED,
        ImportStatusEnum.ADDED,
      ]);
      expect(component.isLoading).toBeFalse();
      expect(alertService.danger).toHaveBeenCalled();
      expect(alertService.success).not.toHaveBeenCalled();
      expect(TestBed.inject(BsModalRef).hide).not.toHaveBeenCalled();
    });

    it('ignores a second import while one is running', async () => {
      component.rows = [row()];
      component.selectedItems = [row()];
      component.isLoading = true;

      await component.import();

      expect(optionsManagement.addOption).not.toHaveBeenCalled();
    });
  });

  describe('onFilesDropped()', () => {
    let detail: jasmine.Spy;

    function dropped(content: string, name = 'options.json', type = 'application/json') {
      const file = new File([content], name, { type });

      return [{ file }] as unknown as Parameters<FileImportModalComponent['onFilesDropped']>[0];
    }

    beforeEach(() => {
      detail = TestBed.inject(TenantOptionsService).detail as unknown as jasmine.Spy;
      detail.and.callFake(({ key }: { key: string }) =>
        key === 'existing' ? Promise.resolve({}) : Promise.reject(new Error('404'))
      );
    });

    it('lists the options of the dropped file and marks existing ones as conflicts', async () => {
      await component.onFilesDropped(
        dropped(
          JSON.stringify([
            { category: 'cat', key: 'existing', value: 'a' },
            { category: 'cat', key: 'fresh', value: 'b' },
          ])
        )
      );
      await new Promise((resolve) => setTimeout(resolve));

      expect(component.rows.map((r) => [r.id, r.status])).toEqual([
        ['cat-existing', ImportStatusEnum.CONFLICT],
        ['cat-fresh', ImportStatusEnum.NEW],
      ]);
    });

    it('reads a .json file the browser reports without a MIME type', async () => {
      await component.onFilesDropped(
        dropped(JSON.stringify([{ category: 'cat', key: 'fresh', value: 'b' }]), 'options.json', '')
      );

      expect(component.rows.length).toBe(1);
      expect(alertService.danger).not.toHaveBeenCalled();
    });

    it('imports the valid entries and warns how many were skipped', async () => {
      await component.onFilesDropped(
        dropped(
          JSON.stringify([
            { category: 'cat', key: 'fresh', value: 'b' },
            { category: 'cat', key: '', value: 'no key' },
            { category: 'cat', key: 'number', value: 5 },
          ])
        )
      );

      expect(component.rows.map((r) => r.id)).toEqual(['cat-fresh']);
      expect(TestBed.inject(TranslateService).instant).toHaveBeenCalledWith(
        '{{count}} entries were skipped because they have no category, key or text value.',
        { count: 2 }
      );
      expect(alertService.warning).toHaveBeenCalledTimes(1);
    });

    it('does not warn when every entry is valid', async () => {
      await component.onFilesDropped(
        dropped(JSON.stringify([{ category: 'c', key: 'k', value: 'v' }]))
      );

      expect(alertService.warning).not.toHaveBeenCalled();
    });

    it('reports a file that does not hold an array of options', async () => {
      await component.onFilesDropped(dropped('{"not":"an array"}'));

      expect(component.rows).toEqual([]);
      expect(alertService.danger).toHaveBeenCalledWith(
        'Invalid file content. Please select a valid JSON file.',
        'Expected the file to contain an array of tenant options.'
      );
    });

    it('clears the list and the selection when the file is removed', async () => {
      component.rows = [row()];
      component.selectedItems = [row()];

      await component.onFilesDropped(null);

      expect(component.rows).toEqual([]);
      expect(component.selectedItems).toEqual([]);
    });
  });

  describe('isImportableTenantOption()', () => {
    it('requires a category, a key and a text value', () => {
      expect(isImportableTenantOption({ category: 'c', key: 'k', value: 'v' })).toBeTrue();
      expect(isImportableTenantOption({ category: 'c', key: 'k', value: '' })).toBeTrue();
      expect(isImportableTenantOption({ category: 'c', key: 'k' })).toBeFalse();
      expect(isImportableTenantOption({ category: 'c', key: 'k', value: 5 })).toBeFalse();
      expect(isImportableTenantOption({ category: '', key: 'k', value: 'v' })).toBeFalse();
      expect(isImportableTenantOption({ category: 'c', key: '', value: 'v' })).toBeFalse();
      expect(isImportableTenantOption({ category: 'c', key: 5, value: 'v' })).toBeFalse();
      expect(isImportableTenantOption(null)).toBeFalse();
    });
  });
});
