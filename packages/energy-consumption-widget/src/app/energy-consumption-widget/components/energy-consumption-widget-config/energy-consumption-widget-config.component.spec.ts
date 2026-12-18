import {
  ChangeDetectionStrategy,
  Component,
  importProvidersFrom,
  NO_ERRORS_SCHEMA,
  type TemplateRef,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MeasurementService } from '@c8y/client';
import { AlertService } from '@c8y/ngx-components';
import { WidgetConfigService } from '@c8y/ngx-components/context-dashboard';
import { FieldType, FormlyModule, type FieldTypeConfig } from '@ngx-formly/core';
import { TranslateService } from '@ngx-translate/core';
import { provideMock } from '~helpers/auto-mock.helper';
import {
  type EnergyConsumptionWidgetConfig,
  EnergyWidgetDateDisplayMode,
  EnergyWidgetDateRange,
} from '../../models/energy-consumption-widget.model';
import { EnergyConsumptionWidgetComponent } from '../energy-consumption-widget/energy-consumption-widget.component';
import { EnergyConsumptionWidgetConfigComponent } from './energy-consumption-widget-config.component';

/** Stands in for the formly types of CoreModule: one control per field. */
@Component({
  selector: 'test-formly-field',
  standalone: true,
  imports: [ReactiveFormsModule, FormlyModule],
  template: `<input
    [type]="props.type ?? 'text'"
    [formControl]="formControl"
    [formlyAttributes]="field"
  />`,
})
class TestFieldComponent extends FieldType<FieldTypeConfig> {}

@Component({
  selector: 'test-formly-checkbox',
  standalone: true,
  imports: [ReactiveFormsModule, FormlyModule],
  template: `<input [formControl]="formControl" [formlyAttributes]="field" type="checkbox" />`,
})
class TestCheckboxComponent extends FieldType<FieldTypeConfig> {}

/** The config component, and where the dashboard shows the preview it registers. */
@Component({
  standalone: true,
  imports: [EnergyConsumptionWidgetConfigComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <c8y-energy-consumption-widget-config [config]="config" />
    <ng-container #preview />
  `,
})
class HostComponent {
  readonly preview = viewChild.required('preview', { read: ViewContainerRef });
  config: EnergyConsumptionWidgetConfig = {
    device: { id: 'dev-1' },
    rangeType: 'date',
    displayMode: EnergyWidgetDateDisplayMode.TOTAL,
    defaultRange: EnergyWidgetDateRange.DAY_7,
    exposeRangeSelect: false,
    type: 'electricity',
    fragment: 'meter',
    series: 'total',
    digits: 2,
  };
}

describe('EnergyConsumptionWidgetConfigComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let previewTemplate: TemplateRef<unknown> | undefined;

  beforeEach(async () => {
    previewTemplate = undefined;
    const widgetConfigService = jasmine.createSpyObj<WidgetConfigService>('WidgetConfigService', [
      'setPreview',
    ]);

    widgetConfigService.setPreview.and.callFake((preview) => {
      previewTemplate = preview as TemplateRef<unknown>;
    });

    const measurementService = jasmine.createSpyObj<MeasurementService>('MeasurementService', [
      'list',
    ]);

    measurementService.list.and.resolveTo({ data: [], paging: {} } as never);

    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        importProvidersFrom(
          FormlyModule.forRoot({
            types: [
              { name: 'input', component: TestFieldComponent },
              { name: 'number', component: TestFieldComponent },
              { name: 'select', component: TestFieldComponent },
              { name: 'checkbox', component: TestCheckboxComponent },
            ],
          })
        ),
        { provide: WidgetConfigService, useValue: widgetConfigService },
        { provide: MeasurementService, useValue: measurementService },
        provideMock(AlertService),
        provideMock(TranslateService),
      ],
    })
      // CoreModule needs the platform; the test brings formly and its field types itself
      .overrideComponent(EnergyConsumptionWidgetConfigComponent, {
        set: { imports: [FormlyModule, EnergyConsumptionWidgetComponent] },
      })
      // the real template of the widget, without the chart and the loading indicator
      .overrideComponent(EnergyConsumptionWidgetComponent, {
        set: { imports: [FormsModule], providers: [], schemas: [NO_ERRORS_SCHEMA] },
      });

    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  /** Runs change detection, as the app does after an event, and waits for the widget's data. */
  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Shows the registered preview the way the widget config dialog does. */
  async function showPreview(): Promise<void> {
    expect(previewTemplate).withContext('the config component registers a preview').toBeDefined();
    fixture.componentInstance.preview().createEmbeddedView(previewTemplate!);
    await settle();
  }

  function query<T extends Element>(selector: string): T | null {
    return (fixture.nativeElement as HTMLElement).querySelector<T>(selector);
  }

  it('shows the range select in the preview as soon as "Expose Range Select" is ticked', async () => {
    await showPreview();
    expect(query('c8y-energy-consumption-widget header select')).toBeNull();

    query<HTMLInputElement>('input[id*="_exposeRangeSelect_"]')!.click();
    await settle();

    expect(query('c8y-energy-consumption-widget header select')).not.toBeNull();
  });

  it('hides the range select in the preview again when the box is unticked', async () => {
    await showPreview();
    const checkbox = query<HTMLInputElement>('input[id*="_exposeRangeSelect_"]')!;

    checkbox.click();
    await settle();
    expect(query('c8y-energy-consumption-widget header select')).not.toBeNull();

    checkbox.click();
    await settle();

    expect(query('c8y-energy-consumption-widget header select')).toBeNull();
  });
  it('loads the asset picked in the asset selector after a form edit', async () => {
    await showPreview();
    query<HTMLInputElement>('input[id*="_exposeRangeSelect_"]')!.click();
    await settle();

    // the asset selector of the config dialog: WidgetConfigService.updateConfig({ device }) ends in
    // Object.assign() on the config object the config component got
    Object.assign(fixture.componentInstance.config, { device: { id: 'dev-2' } });
    await settle();

    const list = (TestBed.inject(MeasurementService) as jasmine.SpyObj<MeasurementService>).list;

    list.calls.reset();
    const select = query<HTMLSelectElement>('c8y-energy-consumption-widget header select')!;

    select.selectedIndex = 0;
    select.dispatchEvent(new Event('change'));
    await settle();

    expect(list).toHaveBeenCalled();
    expect(list.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ source: 'dev-2' }));
  });
  it('starts the preview of a new widget with the defaults of the form', () => {
    const widgetConfigService = TestBed.inject(
      WidgetConfigService
    ) as jasmine.SpyObj<WidgetConfigService>;
    const list = (TestBed.inject(MeasurementService) as jasmine.SpyObj<MeasurementService>).list;

    // the dialog can show the preview in the same change detection pass that registers it
    widgetConfigService.setPreview.and.callFake((preview) => {
      (preview as TemplateRef<unknown>).createEmbeddedView({}).detectChanges();
    });
    list.calls.reset();
    // a widget just added: no range yet, the form fills in "7 days"
    const newWidget = TestBed.createComponent(HostComponent);
    const { defaultRange: _, ...withoutRange } = newWidget.componentInstance.config;

    newWidget.componentInstance.config = withoutRange as EnergyConsumptionWidgetConfig;
    newWidget.detectChanges();

    // 7 days: now plus one reading per day boundary
    expect(list).toHaveBeenCalledTimes(8);
  });
});
