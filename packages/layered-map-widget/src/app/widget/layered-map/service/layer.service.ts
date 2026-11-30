import { inject, Injectable } from '@angular/core';
import type { IManagedObject } from '@c8y/client';
import { FeatureGroup, type LatLng, latLng, Marker } from 'leaflet';
import { has, isEmpty, set } from 'lodash';
import {
  type BasicLayerConfig,
  isQueryLayerConfig,
  type LayerConfig,
  MyLayer,
  type PollingDelta,
} from '../layered-map-widget.model';
import { MarkerIconService } from './marker-icon.service';
import { PopUpService } from './popup.service';
import { QueryLayerService } from './query-layer.service';

type Position = { lat: number; lng: number; alt?: number };
type AlarmStatus = { critical?: number; major?: number; minor?: number; warning?: number };

@Injectable({ providedIn: 'root' })
export class LayerService {
  private popupService = inject(PopUpService);
  private markerIconService = inject(MarkerIconService);
  private queryLayerService = inject(QueryLayerService);

  createLayers(configs: LayerConfig<BasicLayerConfig>[]): MyLayer[] {
    return configs.map((cfg) => this.createLayer(cfg));
  }

  load(layer: MyLayer) {
    const cfg = layer.config;

    if (isQueryLayerConfig(cfg)) {
      layer.initialLoad = this.fetchRequestForType(cfg.type, cfg.filter).then((devices) =>
        this.responseHandlerForType(cfg.type, devices, layer)
      );
    }
  }

  createLayer(setup: LayerConfig<BasicLayerConfig>) {
    return Object.assign(new MyLayer(), setup);
  }

  updateMarkerIcon(
    deviceId: string,
    layer: MyLayer & LayerConfig<BasicLayerConfig>,
    status: {
      critical?: number;
      major?: number;
      minor?: number;
      warning?: number;
    }
  ) {
    const severity = (['critical', 'major', 'minor', 'warning'] as const).find(
      (level) => status?.[level]
    );
    const classNames = severity ? `status ${severity}` : '';

    const marker = layer.markerCache.get(deviceId);

    if (!marker) {
      return;
    }

    // A device with an active alarm takes the platform's color of its highest severity (`.status.<severity>`): no
    // inline color and no `text-primary` (`!important`) over it. Without one, the marker looks like any other.
    const look = this.markerLook(layer);
    const icon = severity
      ? this.markerIconService.getIcon(layer.config.icon, classNames, null, {
          deviceId,
          status: severity,
        })
      : this.markerIconService.getIcon(layer.config.icon, look.classNames, look.color, {
          deviceId,
        });

    marker.setIcon(icon);
  }

  updateManagedObjects(mos: IManagedObject[], layer: MyLayer): void {
    for (const mo of mos) {
      this.rememberName(mo, layer);
      const marker = this.updatePosition(layer, mo.id, mo['c8y_Position'] as Position | undefined);

      // after the position: a device's first position creates its marker
      if (isQueryLayerConfig(layer.config) && layer.config.type === 'Alarm') {
        this.updateMarkerIcon(mo.id, layer, mo['c8y_ActiveAlarmsStatus'] as AlarmStatus);
      }

      if (marker) {
        this.popupService.getPopupComponent(marker)?.onUpdate(mo);
      }
    }
  }

  updatePollingDelta(delta: PollingDelta, layer: MyLayer): void {
    for (const d of delta.add) {
      layer.devices.push(d.id);
      this.rememberName(d, layer);

      if (has(d, 'c8y_Position') && !isEmpty(d.c8y_Position)) {
        this.updatePosition(layer, d.id, d.c8y_Position as Position | undefined);

        if (isQueryLayerConfig(layer.config) && layer.config.type === 'Alarm') {
          this.updateMarkerIcon(d.id, layer, d['c8y_ActiveAlarmsStatus'] as AlarmStatus);
        }
      }
    }

    for (const toDeleteId of delta.remove) {
      layer.devices = layer.devices.filter((id) => id !== toDeleteId);
      layer.names.delete(toDeleteId);

      if (layer.coordinates.has(toDeleteId)) {
        layer.coordinates.delete(toDeleteId);
      }

      const markerToDelete = layer.markerCache.get(toDeleteId);

      if (markerToDelete) {
        this.popupService.destroyPopup(markerToDelete);
        layer.group.removeLayer(markerToDelete);
        layer.markerCache.delete(toDeleteId);
      }
    }

    for (const { id, name } of delta.renamed) {
      this.rememberName({ id, name }, layer);
    }
  }

  /**
   * Destroys all markers (and their popup components) of the given layers and
   * clears their caches. Call this when tearing the widget down so popup
   * components do not leak in the {@link PopUpService} / change-detection loop.
   */
  tearDown(layers: MyLayer[]): void {
    for (const layer of layers) {
      layer.markerCache.forEach((marker) => this.popupService.destroyPopup(marker));
      layer.names.clear();
      layer.group.clearLayers();
      layer.markerCache.clear();
      layer.coordinates.clear();
    }
  }

  createLayerGroup(layer: MyLayer): void {
    const markers = [...layer.coordinates.entries()].map(([key, coord]) => {
      const marker = this.createMarker(key, coord, layer);

      layer.markerCache.set(key, marker);

      return marker;
    });

    layer.group = new FeatureGroup(markers);
  }

  extractMinMaxBounds(allLayers: MyLayer[]) {
    const markers = allLayers.flatMap((l) => [...l.markerCache.values()]);

    if (isEmpty(markers)) {
      return undefined;
    }

    return new FeatureGroup(markers).getBounds();
  }

  private fetchRequestForType(type: string, filter: object) {
    switch (type) {
      case 'Alarm':
        return this.queryLayerService.fetchByAlarmQuery(filter);
      case 'Inventory':
        return this.queryLayerService.fetchByInventoryQuery(filter);
      case 'Event':
        return this.queryLayerService.fetchByEventQuery(filter);
      default:
        return Promise.reject(new Error(`Unknown type: ${type}`));
    }
  }

  private responseHandlerForType(type: string, devices: IManagedObject[], layer: MyLayer) {
    layer.devices = devices.map((d) => d.id);
    // a layer shown again after it was hidden is loaded again while its markers are kept: rename them
    devices.forEach((d) => this.rememberName(d, layer));

    if (type === 'Alarm') {
      devices.forEach((d) => {
        this.updatePosition(layer, d.id, d['c8y_Position'] as Position | undefined);
        this.updateMarkerIcon(d.id, layer, d['c8y_ActiveAlarmsStatus'] as AlarmStatus);
      });
    } else {
      layer.devices = devices.map((d) => d.id);
      devices.forEach((d) =>
        this.updatePosition(layer, d.id, d['c8y_Position'] as Position | undefined)
      );
    }
  }

  /**
   * Keeps the device's name with the layer and, when the layer already shows the device, renames its marker. Per
   * layer, not in this root service: a device two widgets show keeps its name when one of them is closed.
   */
  private rememberName(mo: { id: string; name?: unknown }, layer: MyLayer): void {
    if (typeof mo.name !== 'string') {
      return;
    }

    layer.names.set(mo.id, mo.name);
    const marker = layer.markerCache.get(mo.id);

    if (marker && marker.options.title !== mo.name) {
      // Leaflet reads `options.title` only when it creates the icon element: update both
      marker.options.title = mo.name;
      marker.getElement()?.setAttribute('title', mo.name);
    }
  }

  /** The layer's marker color, or the `text-primary` fallback when it has none configured. */
  private markerLook(layer: MyLayer): { color: string; classNames: string } {
    const hasCustomColor = !!layer.config.color?.length;

    // `.text-primary` sets its colour with `!important`, which overrides the inline
    // colour and would force every marker to the brand colour. Only use it as a
    // fallback when no custom colour is configured.
    return hasCustomColor
      ? { color: layer.config.color, classNames: '' }
      : { color: '#ffffff', classNames: 'text-primary' };
  }

  private createMarker(deviceId: string, coordinate: LatLng, layer: MyLayer) {
    const { classNames, color } = this.markerLook(layer);
    const icon = this.markerIconService.getIcon(layer.config.icon, classNames, color, {
      deviceId,
    });
    const popup = this.popupService.getPopup({ deviceId, layer });

    const marker = new Marker(coordinate, {
      icon,
      // the accessible name of the marker (Leaflet renders it as a button): WCAG 4.1.2
      title: layer.names.get(deviceId) ?? deviceId,
    });

    marker.bindPopup(popup.html, {
      offset: [0, -24],
      minWidth: 160,
      maxWidth: 280,
      autoPan: true,
    });
    const attachedPopup = marker.getPopup();

    if (attachedPopup) {
      set(attachedPopup, 'ref', popup.ref);
    }

    return marker;
  }

  private updatePosition(
    layer: MyLayer,
    id: string,
    position: Position | undefined
  ): Marker | undefined {
    let marker: Marker | undefined = undefined;

    if (!position) {
      if (layer.coordinates.has(id)) {
        const staleMarker = layer.markerCache.get(id);

        if (staleMarker) {
          this.popupService.destroyPopup(staleMarker);
          layer.group.removeLayer(staleMarker);
        }

        layer.coordinates.delete(id);
        layer.markerCache.delete(id);
      }

      return marker;
    }

    // we haven't had any position yet
    if (!layer.coordinates.has(id)) {
      const coordinate = latLng(position);

      layer.coordinates.set(id, coordinate);
      marker = this.createMarker(id, coordinate, layer);
      layer.markerCache.set(id, marker);
      layer.group.addLayer(marker);
    } else {
      const oldCoord = layer.coordinates.get(id);
      const newCoord = latLng(position);

      marker = layer.markerCache.get(id);

      if (marker && oldCoord && oldCoord.distanceTo(newCoord) > 0) {
        layer.coordinates.set(id, newCoord);
        marker.setLatLng(newCoord);
      }
    }

    return marker;
  }
}
