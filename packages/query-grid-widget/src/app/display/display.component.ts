import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
} from '@angular/core';
import { DatePipe, IconDirective } from '@c8y/ngx-components';
import type { DisplayModel, Tone } from '../api/display-model';
import { intlFormatters } from '../template/template-engine';

/**
 * Renders a (sanitized) display model with the platform's own styles: text, numbers, dates,
 * labels as badges, progress bars, icons and links. Values are bound as text only.
 */
@Component({
  selector: 'ps-query-grid-display',
  standalone: true,
  imports: [DecimalPipe, DatePipe, IconDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let m = model();
    @if (m) {
      @switch (m.kind) {
        @case ('text') {
          <span class="ps-query-grid-display__text" [attr.title]="m.title || null">{{
            m.text
          }}</span>
        }
        @case ('number') {
          <span class="ps-query-grid-display__number"
            >{{ m.value | number: digits() }}
            @if (m.unit) {
              &nbsp;{{ m.unit }}
            }
          </span>
        }
        @case ('date') {
          @if (m.format === 'relative') {
            <time [attr.datetime]="m.iso" [title]="m.iso | c8yDate: 'medium'">{{
              relative()
            }}</time>
          } @else {
            <time [attr.datetime]="m.iso">{{ m.iso | c8yDate: m.format ?? 'medium' }}</time>
          }
        }
        @case ('badge') {
          <span class="label" [class]="'label label-' + m.tone">{{ m.label }}</span>
        }
        @case ('progress') {
          <span class="ps-query-grid-display__progress">
            <span
              class="progress m-b-0"
              [attr.aria-label]="name() || null"
              [attr.aria-valuenow]="round(m.percent)"
              [attr.aria-valuetext]="m.label ?? (m.percent | number: '1.0-0') + ' %'"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <span
                class="progress-bar"
                [class]="toneClass('progress-bar', m.tone)"
                [style.width.%]="m.percent"
              ></span>
            </span>
            <span class="ps-query-grid-display__progress-label">{{
              m.label ?? (m.percent | number: '1.0-0') + ' %'
            }}</span>
          </span>
        }
        @case ('icon') {
          <span class="ps-query-grid-display__icon">
            <i
              [c8yIcon]="m.icon"
              [class]="toneClass('text', m.tone)"
              [attr.role]="m.label && !m.showLabel ? 'img' : null"
              [attr.aria-label]="m.label && !m.showLabel ? m.label : null"
              [attr.aria-hidden]="m.label && !m.showLabel ? null : 'true'"
              [attr.title]="m.label || null"
            ></i>
            @if (m.showLabel && m.label) {
              <span>{{ m.label }}</span>
            }
          </span>
        }
        @case ('link') {
          <a [href]="m.route">{{ m.text }}</a>
        }
        @case ('composite') {
          @for (part of m.parts; track $index) {
            @if (!$first && m.separator) {
              <span class="ps-query-grid-display__separator">{{ m.separator }}</span>
            }
            <ps-query-grid-display [model]="part" [name]="name()" />
          }
        }
      }
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      max-width: 100%;
    }
    .ps-query-grid-display__text {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ps-query-grid-display__number {
      font-variant-numeric: tabular-nums;
    }
    .ps-query-grid-display__progress {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      min-width: 120px;
    }
    .ps-query-grid-display__progress .progress {
      flex: 1 1 auto;
      height: 8px;
      display: block;
    }
    .ps-query-grid-display__progress-label {
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .ps-query-grid-display__icon {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
  `,
})
export class QueryGridDisplayComponent {
  readonly model = input<DisplayModel | null>(null);
  /** What the value is, e.g. the column header: the accessible name of a progress bar. */
  readonly name = input('');

  private readonly locale = inject(LOCALE_ID);

  readonly digits = computed(() => {
    const m = this.model();

    if (m?.kind !== 'number') {
      return '1.0-3';
    }

    return m.decimals === undefined ? '1.0-3' : `1.${m.decimals}-${m.decimals}`;
  });

  readonly relative = computed(() => {
    const m = this.model();

    return m?.kind === 'date' ? intlFormatters(this.locale).date(m.iso, 'relative') : '';
  });

  /** `(7 - 0) / 100 * 100` is 7.000000000000001: screen readers would read all of it. */
  round(percent: number): number {
    return Math.round(percent);
  }

  toneClass(prefix: string, tone: Tone | undefined): string {
    return tone && tone !== 'default' ? `${prefix}-${tone}` : prefix === 'text' ? '' : prefix;
  }
}
