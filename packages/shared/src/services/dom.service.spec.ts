import { ApplicationRef, Component, type ComponentRef, type EmbeddedViewRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DomService } from './dom.service';

@Component({
  selector: 'test-dom-service-host',
  template: '<span>dynamic</span>',
})
class DynamicComponent {}

describe('DomService', () => {
  let service: DomService;
  let appRef: ApplicationRef;
  let created: ComponentRef<DynamicComponent> | undefined;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [DomService] });

    service = TestBed.inject(DomService);
    // `ApplicationRef` is not stubbed: replacing that token breaks Angular's
    // own change-detection scheduler, which resolves it internally.
    appRef = TestBed.inject(ApplicationRef);
  });

  afterEach(() => {
    created?.destroy();
    created = undefined;
  });

  it('creates the component, attaches its view and appends its host element to the body', () => {
    const attachView = spyOn(appRef, 'attachView').and.callThrough();

    created = service.appendComponentToBody(DynamicComponent);

    expect(created.instance).toEqual(jasmine.any(DynamicComponent));
    expect(attachView).toHaveBeenCalledWith(created.hostView);
    const host = (created.hostView as EmbeddedViewRef<DynamicComponent>)
      .rootNodes[0] as HTMLElement;

    expect(host.parentElement).toBe(document.body);
    expect(host.tagName.toLowerCase()).toBe('test-dom-service-host');
  });

  it('detaches and destroys a component ref', () => {
    const detachView = spyOn(appRef, 'detachView');
    const hostView = {} as EmbeddedViewRef<unknown>;
    const destroy = jasmine.createSpy('destroy');
    const componentRef = { hostView, destroy } as unknown as ComponentRef<unknown>;

    service.destroyComponent(componentRef);

    expect(detachView).toHaveBeenCalledWith(hostView);
    expect(destroy).toHaveBeenCalled();
  });
});
