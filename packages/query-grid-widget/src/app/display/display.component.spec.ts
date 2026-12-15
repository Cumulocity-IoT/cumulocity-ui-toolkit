import { TestBed } from '@angular/core/testing';
import type { DisplayModel } from '../api/display-model';
import { QueryGridDisplayComponent } from './display.component';

describe('QueryGridDisplayComponent', () => {
  function render(model: DisplayModel, name = 'Level'): HTMLElement {
    const fixture = TestBed.createComponent(QueryGridDisplayComponent);

    fixture.componentRef.setInput('model', model);
    fixture.componentRef.setInput('name', name);
    fixture.detectChanges();

    return fixture.nativeElement as HTMLElement;
  }

  it('names a progress bar after its column and announces a whole percentage', () => {
    // (7 - 0) / (100 - 0) * 100 is 7.000000000000001 in floating point
    const bar = render({
      kind: 'progress',
      percent: 7.000000000000001,
      label: '7 %',
    }).querySelector('[role="progressbar"]');

    expect(bar?.getAttribute('aria-label')).toBe('Level');
    expect(bar?.getAttribute('aria-valuenow')).toBe('7');
    expect(bar?.getAttribute('aria-valuetext')).toBe('7 %');
  });

  it('renders text as text, never as markup', () => {
    const el = render({ kind: 'text', text: '<img src=x onerror=alert(1)>' });

    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
