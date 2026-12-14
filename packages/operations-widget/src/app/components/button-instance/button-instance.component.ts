import {
  inject,
  output,
  Component,
  Input,
  type TemplateRef,
  ChangeDetectionStrategy,
} from '@angular/core';
import { type BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { type OperationButtonConfig } from '../../models/operations-widget-config.model';
import { CoreModule } from '@c8y/ngx-components';

@Component({
  selector: 'button-instance',
  templateUrl: './button-instance.component.html',
  styleUrls: ['./button-instance.component.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CoreModule],
})
export class ButtonInstanceComponent {
  private modalService = inject(BsModalService);

  @Input() config: OperationButtonConfig;
  @Input() preview: boolean = false;
  readonly clickedOperation = output<OperationButtonConfig>();

  modalRef?: BsModalRef;

  createOperation(event: Event): void {
    event.stopPropagation();

    if (!this.preview) this.clickedOperation.emit(this.config);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  openModal(template: TemplateRef<any>, size: 'modal-lg'): void {
    if (!this.config.showModal) {
      this.clickedOperation.emit(this.config);
    } else {
      this.modalRef = this.modalService.show(template, { class: size });
    }
  }
}
