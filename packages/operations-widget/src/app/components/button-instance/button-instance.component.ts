import { inject, input, viewChild, Component, Input, type TemplateRef } from '@angular/core';
import { type BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import type { OperationButtonConfig } from '../../models/operations-widget-config.model';
import { CoreModule } from '@c8y/ngx-components';
import { PendingActionDirective } from '~components/pending-action/pending-action.directive';

@Component({
  selector: 'button-instance',
  templateUrl: './button-instance.component.html',
  styleUrls: ['./button-instance.component.scss'],
  standalone: true,
  imports: [CoreModule, PendingActionDirective],
})
export class ButtonInstanceComponent {
  private modalService = inject(BsModalService);

  @Input() config: OperationButtonConfig;
  @Input() preview: boolean = false;
  /** Sends the button's operation; the button (or the confirm button) is pending until the promise settles. */
  readonly send = input<(config: OperationButtonConfig) => Promise<void> | void>();

  modalRef?: BsModalRef;
  private readonly confirmTemplate = viewChild.required<TemplateRef<unknown>>('confirm');

  /** The widget's button: sends at once, or asks for confirmation first. */
  readonly onButton = (): Promise<void> | void => {
    if (this.config.showModal) {
      this.modalRef = this.modalService.show(this.confirmTemplate(), { class: 'modal-sm' });

      return;
    }

    return this.sendOperation();
  };

  /** The confirm button: the dialog stays open, with the button pending, until the operation is created. */
  readonly confirmSend = async (): Promise<void> => {
    await this.sendOperation();
    this.modalRef?.hide();
  };

  private sendOperation(): Promise<void> | void {
    if (!this.preview) return this.send()?.(this.config);
  }
}
