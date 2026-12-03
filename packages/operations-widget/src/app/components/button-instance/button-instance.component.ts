import { inject, input, viewChild, Component, Input, type TemplateRef } from '@angular/core';
import { type BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import type { OperationButtonConfig } from '../../models/operations-widget-config.model';
import { CoreModule } from '@c8y/ngx-components';
import { take } from 'rxjs';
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
  /** The send the confirmation started, if any: the widget's button stays pending until it is done. */
  private confirmedSend?: Promise<void>;

  /**
   * The widget's button: sends at once, or asks for confirmation first. With a confirmation, the button is pending
   * until the dialog is closed and the send it started is done: Esc closes the dialog while the operation is being
   * created, and the button must not open a second confirmation (a second send) meanwhile.
   */
  readonly onButton = (): Promise<void> | void => {
    if (!this.config.showModal) return this.sendOperation();

    this.confirmedSend = undefined;
    const ref = this.modalService.show(this.confirmTemplate(), { class: 'modal-sm' });

    this.modalRef = ref;
    if (!ref.onHidden) return;
    const hidden = ref.onHidden;

    return new Promise<void>((done) =>
      hidden.pipe(take(1)).subscribe(() => done(this.confirmedSend))
    );
  };

  /** The confirm button: the dialog stays open, with the button pending, until the operation is created. */
  readonly confirmSend = async (): Promise<void> => {
    // this dialog, not `modalRef` at the end: the button may have opened another one by then
    const ref = this.modalRef;

    this.confirmedSend = Promise.resolve(this.sendOperation());
    await this.confirmedSend;
    ref?.hide();
  };

  private sendOperation(): Promise<void> | void {
    if (!this.preview) return this.send()?.(this.config);
  }
}
