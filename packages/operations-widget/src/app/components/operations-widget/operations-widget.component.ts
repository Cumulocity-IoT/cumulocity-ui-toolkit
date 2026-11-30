import { Component, inject, Input, type TemplateRef, viewChild } from '@angular/core';
import type { IOperation } from '@c8y/client';
import { AlertService, CoreModule } from '@c8y/ngx-components';
import type {
  OperationButtonConfig,
  OperationParamConfig,
  OperationWidgetConfig,
} from '../../models/operations-widget-config.model';
import { type BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { FormGroup } from '@angular/forms';
import type { FormlyFieldConfig } from '@ngx-formly/core';
import { OperationsWidgetService } from '../../services/operations-widget.service';
import { ButtonInstanceComponent } from '../button-instance/button-instance.component';
import { isToCreateIOperation } from '~helpers/domain-model-type.helper';
import { removePlaceholders } from '~helpers/extract-placeholders';
import { cloneDeep } from 'lodash';
import { PendingActionDirective } from '~components/pending-action/pending-action.directive';
@Component({
  selector: 'c8y-operations-widget',
  templateUrl: './operations-widget.component.html',
  styleUrls: ['./operations-widget.component.scss'],
  standalone: true,
  imports: [CoreModule, ButtonInstanceComponent, PendingActionDirective],
  providers: [OperationsWidgetService],
})
export class OperationsWidgetComponent {
  private alertService = inject(AlertService);
  private modalService = inject(BsModalService);
  private operationsWidgetService = inject(OperationsWidgetService);
  modalRef: BsModalRef;
  form = new FormGroup({});
  model: object = {};
  formlyFields: FormlyFieldConfig[] = [];

  @Input() config: OperationWidgetConfig = {};
  buttons: OperationButtonConfig[] = [];
  operationValue: Partial<IOperation> = {};
  selectedButton?: OperationButtonConfig;
  previewPayload: string = '';
  payloadData: Record<string, unknown> = {};

  private readonly operationModal = viewChild.required<TemplateRef<unknown>>('operationModal');

  /** The form's Send: the modal stays open, with Send pending, until the operation is created. */
  readonly sendOperation = async (): Promise<void> => {
    const button = this.selectedButton;

    // The modal can only be opened from a button, so this is defensive only.
    if (button) {
      if (isToCreateIOperation(this.payloadData)) {
        await this.operationsWidgetService.createOperation(button, this.payloadData);
      } else {
        this.alertService.danger('No valid Operation!', button.operationValue);
      }
    }
    this.modalRef.hide();
  };

  /** A widget button: the button stays pending while it creates the operation (not while its form is open). */
  readonly send = (button: OperationButtonConfig): Promise<void> =>
    this.onButtonClick(button, this.operationModal());

  cancelOperation() {
    this.model = {};
    this.payloadData = {};
    this.previewPayload = '';
    this.modalRef.hide();
  }

  async onButtonClick(
    button: OperationButtonConfig,
    template: TemplateRef<unknown>
  ): Promise<void> {
    this.selectedButton = button;

    if (!this.config.device || !this.config.device.id) {
      this.alertService.danger(
        `No target device configured for this widget. Unable to create operation.`
      );

      return;
    }

    this.operationValue = JSON.parse(button.operationValue) as Partial<IOperation>;
    removePlaceholders(this.operationValue);
    this.model = cloneDeep(this.operationValue ?? {});

    if (button.fields?.length) {
      this.generateFormlyFields(button);
      this.modalRef = this.modalService.show(template);
    } else {
      if (isToCreateIOperation(this.operationValue)) {
        await this.operationsWidgetService.createOperation(button, this.operationValue);
      } else {
        this.alertService.danger('No valid Operation!', JSON.stringify(this.operationValue));
      }
    }
  }

  onFormModelChange() {
    this.previewPayload = JSON.stringify(
      this.jsonArrayOrObject(this.operationValue, this.model) as unknown,
      undefined,
      2
    );
    this.payloadData = this.jsonArrayOrObject(this.operationValue, this.model) as Record<
      string,
      unknown
    >;
  }

  private jsonArrayOrObject<T extends object>(existing: T | T[], newData: Partial<T>): T | T[] {
    // If it's an array, push the new data
    if (Array.isArray(existing)) {
      return [...existing, newData] as T[];
    }

    // If it's an object, merge properties
    if (existing !== null && typeof existing === 'object') {
      return { ...existing, ...newData };
    }

    return existing;
  }

  private generateFormlyFields(button: OperationButtonConfig) {
    if (!button.fields) return;

    this.formlyFields = button.fields.map((field: OperationParamConfig) => {
      const fieldConfig: FormlyFieldConfig = {
        key: field.path,
        type: field.type,
        props: {
          label: field.label || field.key,
          required: true,
        },
      };
      // `FormlyFieldConfig.props` is optional; capture it once so the branches
      // below do not each have to re-assert it.
      const props = (fieldConfig.props ??= {});

      // Special handling for Select/Dropdown
      if (field.type === 'select') {
        fieldConfig.type = 'select';
        props.options = (field.options ?? []).map((opt) => ({
          label: opt.label,
          value: opt.value,
        }));
      }
      // Special handling for Number (HTML input type)
      else if (field.type === 'number') {
        fieldConfig.type = 'input';
        props.type = 'number';
      }
      // Default Text Input
      else {
        fieldConfig.type = 'input';
        props.type = 'text';
      }

      return fieldConfig;
    });
  }
}
