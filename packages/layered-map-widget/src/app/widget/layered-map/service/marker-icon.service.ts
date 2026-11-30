import { Injectable } from '@angular/core';
import { divIcon, type DivIcon } from 'leaflet';
import { escapeHtml, safeCssColor, safeIconName } from '../utils/sanitize';

@Injectable({ providedIn: 'root' })
export class MarkerIconService {
  /**
   * @param hook What the marker stands for, exposed as data attributes next to the `data-cy` hook
   * (`data-device-id`, `data-status`: the alarm severity or `none`), for tests and styling hooks.
   */
  getIcon(
    icon = 'globe',
    classNames = 'text-primary',
    /** `null`: no inline color, the classes color the marker (an alarm's `status <severity>`). */
    color: string | null = '#ffffff',
    hook: { deviceId?: string; status?: string } = {}
  ): DivIcon {
    // `icon`, `classNames` and `color` come from persisted layer configuration,
    // which is untrusted input — see utils/sanitize.ts.
    const safeIcon = safeIconName(icon) ?? 'data-transfer';
    const safeColor = color === null ? null : (safeCssColor(color) ?? '#ffffff');
    const style = safeColor ? `style="color: ${safeColor};"` : '';
    const data = [
      'data-cy="layered-map-widget--marker"',
      `data-device-id="${escapeHtml(hook.deviceId ?? '')}"`,
      `data-icon="${safeIcon}"`,
      ...(safeColor ? [`data-color="${safeColor}"`] : []),
      `data-status="${escapeHtml(hook.status ?? 'none')}"`,
    ].join(' ');
    const leafletMarkerIcon = divIcon({
      html: `<div ${data} class="dlt-c8y-icon-marker icon-3x ${escapeHtml(
        classNames
      )}" ${style}><i class="dlt-c8y-icon-${safeIcon}" /></div>`,
      className: 'c8y-map-marker-icon',
    });
    return leafletMarkerIcon;
  }
}
