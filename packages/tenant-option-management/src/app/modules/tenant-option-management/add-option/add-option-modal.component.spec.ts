import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { provideMock } from '~helpers/auto-mock.helper';
import { type TenantOptionRow } from '../tenant-option-management.model';
import { TenantOptionManagementService } from '../tenant-option-management.service';
import { AddOptionModalComponent } from './add-option-modal.component';

function row(value: string): TenantOptionRow {
  return { id: 'cat-key', category: 'cat', key: 'key', value };
}

describe('AddOptionModalComponent', () => {
  let component: AddOptionModalComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AddOptionModalComponent],
      providers: [
        provideMock(TenantOptionManagementService),
        provideMock(TranslateService),
        { provide: BsModalRef, useValue: { hide: jasmine.createSpy('hide') } },
      ],
    }).overrideComponent(AddOptionModalComponent, { set: { imports: [], template: '' } });

    (TestBed.inject(TranslateService).instant as unknown as jasmine.Spy).and.callFake(
      (key: string) => key
    );
    component = TestBed.createComponent(AddOptionModalComponent).componentInstance;
  });

  describe('setOption()', () => {
    it('opens a JSON value in the JSON tab, formatted for the editor', () => {
      component.setOption(row('{"a":1,"b":[true]}'));

      expect(component.currentTab).toBe('json');
      expect(component.jsonText).toBe('{\n  "a": 1,\n  "b": [\n    true\n  ]\n}');
    });

    it('opens numbers, booleans and plain text in the text tab', () => {
      for (const value of ['42', 'true', 'hello']) {
        component.setOption(row(value));

        expect(component.currentTab).withContext(value).toBe('text');
      }
    });
  });

  describe('onJSONChange()', () => {
    it('takes valid JSON as the value', () => {
      component.onJSONChange('{"a":1}');

      expect(component.option.value).toBe('{"a":1}');
      expect(component.jsonErrorMessage).toBeFalsy();
    });

    it('keeps the last valid value and shows an error for invalid JSON', () => {
      component.onJSONChange('{"a":1}');
      component.onJSONChange('{"a":');

      expect(component.option.value).toBe('{"a":1}');
      expect(component.jsonErrorMessage).toBeTruthy();
    });
  });

  it('starts the JSON tab empty after switching tabs', () => {
    component.setOption(row('{"a":1}'));
    component.changeTab('text');
    component.changeTab('json');

    expect(component.jsonText).toBe('');
    expect(component.option.value).toBe('');
  });
});
