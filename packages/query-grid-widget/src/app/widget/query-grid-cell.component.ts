import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  LOCALE_ID,
  type OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { IManagedObject } from '@c8y/client';
import { CellRendererContext } from '@c8y/ngx-components';
import { from, isObservable, of } from 'rxjs';
import type { CellContext } from '../api/column-type';
import type { DisplayModel } from '../api/display-model';
import { QueryGridDisplayComponent } from '../display/display.component';
import { sanitizeDisplay } from '../display/sanitize-display';
import { intlFormatters, readPath, renderTemplate, toText } from '../template/template-engine';
import { columnSettings, type QueryGridColumn } from './query-grid-columns';

/**
 * The cell of every query grid column: runs the column type's `toDisplay`, checks the
 * result and renders it. A type that is missing (its plugin was removed) or that fails
 * shows the raw value as text.
 */
@Component({
  selector: 'ps-query-grid-cell',
  standalone: true,
  imports: [QueryGridDisplayComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ps-query-grid-display [model]="display()" [name]="header()" />`,
})
export class QueryGridCellComponent implements OnInit {
  private readonly context = inject(CellRendererContext);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);

  readonly display = signal<DisplayModel | null>(null);
  readonly header = signal('');

  ngOnInit(): void {
    const spec = (this.context.property as unknown as QueryGridColumn).queryGrid;
    const row = (this.context.item ?? {}) as IManagedObject;

    if (!spec) {
      this.display.set(this.fallback(this.context.value));

      return;
    }

    this.header.set(spec.config.header);
    const value = readPath(row, spec.config.path);

    if (!spec.columnType) {
      this.display.set(this.fallback(value));

      return;
    }

    const formatters = intlFormatters(this.locale);
    const cellContext: CellContext = {
      row,
      config: columnSettings(spec),
      path: spec.config.path,
      injector: this.injector,
      renderTemplate: (template, options) => {
        try {
          return renderTemplate(template, row, formatters, options);
        } catch {
          return '';
        }
      },
    };

    let result;

    try {
      result = spec.columnType.toDisplay(value, cellContext);
    } catch {
      this.display.set(this.fallback(value));

      return;
    }

    const result$ = isObservable(result)
      ? result
      : result instanceof Promise
        ? from(result)
        : of(result);

    result$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (model) => this.display.set(sanitizeDisplay(model)),
      error: () => this.display.set(this.fallback(value)),
    });
  }

  private fallback(value: unknown): DisplayModel | null {
    const text = toText(value);

    return text ? { kind: 'text', text } : null;
  }
}
