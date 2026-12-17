/**
 * What a column type returns for a cell. Never HTML: the widget renders each kind with its
 * own components, so neither a property value nor a configuration can inject markup.
 */
export type DisplayModel =
  | TextDisplay
  | NumberDisplay
  | DateDisplay
  | BadgeDisplay
  | ProgressDisplay
  | IconDisplay
  | LinkDisplay
  | CompositeDisplay;

export type Tone = 'default' | 'info' | 'success' | 'warning' | 'danger';

export const TONES: readonly Tone[] = ['default', 'info', 'success', 'warning', 'danger'];

export interface TextDisplay {
  kind: 'text';
  text: string;
  /** Tooltip, e.g. the full value of a shortened text. */
  title?: string;
}

export interface NumberDisplay {
  kind: 'number';
  value: number;
  unit?: string;
  /** Fixed number of decimals; as many as needed if omitted. */
  decimals?: number;
}

export interface DateDisplay {
  kind: 'date';
  /** ISO 8601 date-time. */
  iso: string;
  format?: DateFormat;
}

export type DateFormat = 'short' | 'medium' | 'relative';

export interface BadgeDisplay {
  kind: 'badge';
  label: string;
  tone: Tone;
}

export interface ProgressDisplay {
  kind: 'progress';
  /** 0 to 100; values outside are clamped. */
  percent: number;
  /** Text beside the bar; the rounded percentage if omitted. */
  label?: string;
  tone?: Tone;
}

export interface IconDisplay {
  kind: 'icon';
  /** A platform icon name, e.g. `check-circle`. */
  icon: string;
  tone?: Tone;
  /** Accessible name and tooltip; also shown as text when `showLabel` is set. */
  label?: string;
  showLabel?: boolean;
}

export interface LinkDisplay {
  kind: 'link';
  text: string;
  /** An application route, e.g. `#/device/4711`. Anything else is not rendered as a link. */
  route: string;
}

export interface CompositeDisplay {
  kind: 'composite';
  parts: DisplayModel[];
  /** Text between the parts, e.g. ` · `. */
  separator?: string;
}
