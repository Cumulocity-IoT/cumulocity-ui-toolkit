import type { Provider } from '@angular/core';
import { ComponentLoaderFactory } from 'ngx-bootstrap/component-loader';
import { BsModalService } from 'ngx-bootstrap/modal';
import { PositioningService } from 'ngx-bootstrap/positioning';

/**
 * A `BsModalService` of the plugin's own, for the plugin's provider array.
 *
 * `BsModalService.show()` creates the modal component in the injector of the `ComponentLoaderFactory` it was
 * built with. ngx-bootstrap 22 (Web SDK 1025) provides both in `root`, the shell's injector, and the Web SDK's
 * `CoreModule` no longer imports `ModalModule.forRoot()`, which used to provide them per plugin. Without these
 * providers a modal component that injects one of the plugin's services fails with NG0201.
 */
export function provideModalServices(): Provider[] {
  return [BsModalService, ComponentLoaderFactory, PositioningService];
}
