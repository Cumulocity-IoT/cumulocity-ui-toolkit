import { booleanAttribute, Directive, ErrorHandler, inject, input, signal } from '@angular/core';

/** What the button runs: a returned promise keeps the button pending until it settles. */
export type PendingAction = () => unknown;

/**
 * A button that runs an async action and shows it: while the action's promise is pending the button is disabled,
 * carries the platform's `btn-pending` class and `aria-busy="true"` (Codex: feedback patterns → button pending state),
 * and a second click does nothing. It is active again when the promise settles, success or failure. A failure goes to
 * Angular's `ErrorHandler`: catch it in the action to show the user an alert.
 *
 * ```html
 * <button class="btn btn-primary" [psPendingAction]="save" [disabled]="form.invalid" #saving="psPendingAction">
 *   {{ saving.pending() ? 'Saving…' : 'Save' }}
 * </button>
 * ```
 *
 * Pass the action as a function (an arrow function field keeps `this`), not as a call: `[psPendingAction]="save"`.
 * The button's own `[disabled]` goes through this directive and is kept while nothing is pending.
 */
@Directive({
  selector: 'button[psPendingAction]',
  standalone: true,
  exportAs: 'psPendingAction',
  host: {
    '[disabled]': 'disabled() || pending()',
    '[class.btn-pending]': 'pending()',
    '[attr.aria-busy]': 'pending() || null',
    '(click)': 'run()',
  },
})
export class PendingActionDirective {
  private readonly errorHandler = inject(ErrorHandler);
  readonly action = input.required<PendingAction>({ alias: 'psPendingAction' });
  /** The button's own `[disabled]` (e.g. an invalid form). */
  readonly disabled = input(false, { transform: booleanAttribute });
  /** True while the action's promise has not settled. */
  readonly pending = signal(false);

  run(): void {
    if (this.pending() || this.disabled()) return;

    const result = this.action()();

    if (!isPromiseLike(result)) return;

    this.pending.set(true);
    Promise.resolve(result)
      // explicitly: an unhandled rejection inside the zone is not reported anywhere
      .catch((error: unknown) => this.errorHandler.handleError(error))
      .finally(() => this.pending.set(false));
  }
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as PromiseLike<unknown> | undefined)?.then === 'function';
}
