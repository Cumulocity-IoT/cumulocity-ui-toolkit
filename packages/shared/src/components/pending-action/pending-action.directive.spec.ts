import { Component, ErrorHandler, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { PendingActionDirective } from './pending-action.directive';

/** A promise to settle by hand. */
function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => ((resolve = res), (reject = rej)));

  return { promise, resolve, reject };
}

@Component({
  standalone: true,
  imports: [PendingActionDirective],
  template: `<button
    class="btn btn-primary"
    #pending="psPendingAction"
    [psPendingAction]="action"
    [disabled]="invalid()"
  >
    {{ pending.pending() ? 'Sending…' : 'Send' }}
  </button>`,
})
class HostComponent {
  readonly invalid = signal(false);
  calls = 0;
  next = deferred();
  action: () => Promise<void> | void = () => {
    this.calls++;

    return this.next.promise;
  };
}

describe('PendingActionDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let button: HTMLButtonElement;
  let errors: unknown[];

  /** Lets the promise callbacks run, then renders. */
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    errors = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: ErrorHandler, useValue: { handleError: (e: unknown) => errors.push(e) } },
      ],
    });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    button = fixture.nativeElement.querySelector('button');
  });

  it('is idle before the first click', () => {
    expect(button.disabled).toBeFalse();
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(button.classList).not.toContain('btn-pending');
    expect(button.textContent?.trim()).toBe('Send');
  });

  it('is pending while the action runs: disabled, btn-pending, aria-busy, and its state readable in the template', () => {
    button.click();
    fixture.detectChanges();

    expect(button.disabled).toBeTrue();
    expect(button.classList).toContain('btn-pending');
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.textContent?.trim()).toBe('Sending…');
  });

  it('runs the action once for a double click', () => {
    button.click();
    button.click();
    // a click on a disabled button is not dispatched by a browser, but a programmatic one is: the guard holds anyway
    button.dispatchEvent(new MouseEvent('click'));

    expect(host.calls).toBe(1);
  });

  it('is active again once the action succeeds', async () => {
    button.click();
    host.next.resolve();
    await settle();

    expect(button.disabled).toBeFalse();
    expect(button.classList).not.toContain('btn-pending');
    expect(button.getAttribute('aria-busy')).toBeNull();

    host.next = deferred();
    button.click();

    expect(host.calls).toBe(2);
  });

  it("is active again once the action fails, and passes the error on to the application's error handling", async () => {
    button.click();
    host.next.reject(new Error('boom'));
    await settle();
    await new Promise((r) => setTimeout(r));

    expect(button.disabled).toBeFalse();
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(errors.map((e) => (e as Error).message)).toEqual(['boom']);
  });

  it("keeps the button's own [disabled] (an invalid form) before, during and after the action", async () => {
    host.invalid.set(true);
    fixture.detectChanges();
    expect(button.disabled).toBeTrue();

    host.invalid.set(false);
    fixture.detectChanges();
    button.click();
    host.invalid.set(true);
    host.next.resolve();
    await settle();

    expect(button.disabled).toBeTrue();
    expect(button.getAttribute('aria-busy')).toBeNull();
  });

  it('does not run the action while the button is disabled by its own [disabled]', () => {
    host.invalid.set(true);
    fixture.detectChanges();
    button.dispatchEvent(new MouseEvent('click'));

    expect(host.calls).toBe(0);
  });

  it('handles an action that is synchronous (returns nothing)', () => {
    let ran = 0;

    host.action = () => {
      ran++;
    };
    fixture.detectChanges();
    button.click();
    fixture.detectChanges();

    expect(ran).toBe(1);
    expect(button.disabled).toBeFalse();
    expect(button.getAttribute('aria-busy')).toBeNull();
  });
});
