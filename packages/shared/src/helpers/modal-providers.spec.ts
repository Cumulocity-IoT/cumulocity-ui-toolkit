import {
  Component,
  createEnvironmentInjector,
  EnvironmentInjector,
  inject,
  Injectable,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { provideModalServices } from './modal-providers';

/** A service only the plugin's providers supply, like `ReminderService`. */
@Injectable()
class PluginOnlyService {
  readonly name = 'plugin';
}

@Component({
  selector: 'test-plugin-modal',
  template: '<span class="test-plugin-modal">{{ service.name }}</span>',
})
class PluginModalComponent {
  readonly service = inject(PluginOnlyService);
  readonly modalRef = inject(BsModalRef);
}

describe('provideModalServices', () => {
  let modalRef: BsModalRef<PluginModalComponent> | undefined;

  afterEach(() => {
    modalRef?.hide();
    modalRef = undefined;
    document.querySelectorAll('modal-container, bs-modal-backdrop').forEach((el) => el.remove());
  });

  /** The plugin's environment injector: a child of the shell's, as the module federation shell creates it. */
  function pluginInjector(): EnvironmentInjector {
    return createEnvironmentInjector(
      [PluginOnlyService, ...provideModalServices()],
      TestBed.inject(EnvironmentInjector)
    );
  }

  it('opens modals whose components inject services of the plugin injector', () => {
    const modalService = pluginInjector().get(BsModalService);

    modalRef = modalService.show(PluginModalComponent);

    expect(modalRef.content?.service.name).toBe('plugin');
    expect(document.querySelector('.test-plugin-modal')?.textContent).toBe('plugin');
  });

  it('gives the plugin its own modal service, not the shell root instance', () => {
    expect(pluginInjector().get(BsModalService)).not.toBe(TestBed.inject(BsModalService));
  });
});
