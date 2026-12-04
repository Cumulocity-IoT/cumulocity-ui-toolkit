import { TestBed } from '@angular/core/testing';
import { UserPreferencesService } from '@c8y/ngx-components';
import { of } from 'rxjs';
import { ExplorerDrawerService } from './explorer-drawer.service';

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe('ExplorerDrawerService', () => {
  let navigator: HTMLElement;
  let service: ExplorerDrawerService;

  beforeEach(() => {
    navigator = document.createElement('div');
    navigator.className = 'navigator';
    Object.assign(navigator.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      width: '270px',
      height: '100px',
    });
    document.body.appendChild(navigator);

    TestBed.configureTestingModule({
      providers: [
        {
          provide: UserPreferencesService,
          useValue: { get: () => of(undefined), set: () => Promise.resolve() },
        },
      ],
    });
    service = TestBed.inject(ExplorerDrawerService);
  });

  afterEach(() => {
    service.close();
    navigator.remove();
  });

  it('anchors to the right edge of the navigator on open', () => {
    service.openDrawer();

    expect(service.anchor()?.left).toBe(270);
  });

  it('measures again when the navigator has finished moving off-canvas', () => {
    service.openDrawer();
    // a move at constant width, which a ResizeObserver does not report
    navigator.style.left = '-280px';
    expect(service.anchor()?.left).toBe(270);

    navigator.dispatchEvent(new TransitionEvent('transitionend', { propertyName: 'left' }));

    expect(service.anchor()?.left).toBe(-10);
  });

  it('measures again when the navigator transition is cancelled', () => {
    service.openDrawer();
    navigator.style.left = '-280px';

    navigator.dispatchEvent(new TransitionEvent('transitioncancel', { propertyName: 'left' }));

    expect(service.anchor()?.left).toBe(-10);
  });

  it('ignores transitions of the navigator children', () => {
    const child = document.createElement('span');

    navigator.appendChild(child);
    service.openDrawer();
    navigator.style.left = '-280px';

    child.dispatchEvent(new TransitionEvent('transitionend', { bubbles: true }));

    expect(service.anchor()?.left).toBe(270);
  });

  it('measures again in the frame after a window resize', async () => {
    service.openDrawer();
    window.dispatchEvent(new Event('resize'));
    // the shell moves the navigator after the resize event
    navigator.style.left = '-280px';

    await nextFrame();

    expect(service.anchor()?.left).toBe(-10);
  });

  it('stops measuring when closed', async () => {
    service.openDrawer();
    service.close();
    navigator.style.left = '-280px';

    navigator.dispatchEvent(new TransitionEvent('transitionend'));
    window.dispatchEvent(new Event('resize'));
    await nextFrame();

    expect(service.anchor()?.left).toBe(270);
  });
});
