import { drawerLeft, drawerWidthLimit } from './explorer-drawer.component';
import { DRAWER_MIN_WIDTH } from './explorer-drawer.service';

describe('drawerLeft', () => {
  let container: HTMLElement;
  let drawer: HTMLElement;

  /** Lays the drawer out in a containing block `width` wide, as the viewport would be. */
  function layout(width: number, anchorLeft: number): DOMRect {
    container.style.width = `${width}px`;
    const left = drawerLeft(anchorLeft);

    drawer.style.left = left;
    drawer.style.maxWidth = drawerWidthLimit(left);

    return drawer.getBoundingClientRect();
  }

  beforeEach(() => {
    container = document.createElement('div');
    Object.assign(container.style, { position: 'fixed', top: '0', left: '0', height: '50px' });
    drawer = document.createElement('div');
    Object.assign(drawer.style, { position: 'absolute', top: '0', width: '400px', height: '10px' });
    container.appendChild(drawer);
    document.body.appendChild(container);
  });

  afterEach(() => container.remove());

  it('is the navigator edge when the drawer fits beside it', () => {
    const rect = layout(1920, 48);

    expect(rect.left).toBe(48);
    expect(rect.width).toBe(400);
  });

  it('keeps the drawer inside a narrow viewport when the navigator overlays it', () => {
    const rect = layout(305, 270);

    expect(rect.left).toBe(305 - DRAWER_MIN_WIDTH);
    expect(rect.right).toBe(305);
  });

  it('starts at the viewport edge when the navigator is off-canvas', () => {
    const rect = layout(305, -10);

    expect(rect.left).toBe(0);
    expect(rect.right).toBe(305);
  });

  it('starts at the viewport edge when the viewport is narrower than the minimum width', () => {
    const rect = layout(200, 48);

    expect(rect.left).toBe(0);
    expect(rect.right).toBe(200);
  });
});
