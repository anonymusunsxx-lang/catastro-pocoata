import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import type { Feature, GeoJsonObject } from 'geojson';
import type {
  Canvas,
  CircleMarker,
  GeoJSON as LeafletGeoJSON,
  LatLngBoundsExpression,
  LatLngExpression,
  LeafletMouseEvent,
  Map as LeafletMap,
  PathOptions,
  Renderer,
} from 'leaflet';
import { categoryColor } from '../../data/catastro-colors';
import type {
  CatastroFeature,
  CatastroFeatureCollection,
  CatastroLayer,
  CatastroManifest,
} from '../../data/catastro.types';
import { CatastroDataService } from '../../services/catastro-data.service';
import { MapLayerService } from '../../services/map-layer.service';

const FALLBACK_CENTER: readonly [number, number] = [-18.7034, -66.1661];
const FALLBACK_ZOOM = 16;

function labelFor(feature: Feature): string {
  const text = feature.properties?.['Text'];
  const name = feature.properties?.['name'];
  if (typeof text === 'string' && text.trim().length > 0) {
    return text;
  }
  if (typeof name === 'string' && name.trim().length > 0) {
    return name;
  }
  return '';
}

@Component({
  selector: 'app-map',
  templateUrl: './map.component.html',
  styleUrl: './map.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapComponent {
  private readonly dataService = inject(CatastroDataService);
  private readonly mapLayerService = inject(MapLayerService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');
  private readonly mapReady = signal(false);
  private readonly loading = signal(false);
  private readonly loadError = signal<string | null>(null);

  readonly manifest = this.dataService.manifest;
  readonly visibleLayerCount = computed(() => this.mapLayerService.visibleLayerIds().size);
  readonly includeLocal = this.mapLayerService.includeLocal;

  readonly localMode = computed(() => {
    const manifest = this.manifest();
    if (!manifest) {
      return false;
    }
    const visible = this.mapLayerService.visibleLayerIds();
    const active = manifest.layers.filter((layer) => visible.has(layer.id));
    return active.length > 0 && active.every((layer) => layer.geoCount === 0);
  });

  private leaflet?: typeof import('leaflet');
  private map?: LeafletMap;
  private renderer?: Renderer;
  private highlightLayer?: LeafletGeoJSON;
  private readonly renderedLayers = new Map<string, LeafletGeoJSON>();
  private readonly loadingLayers = new Set<string>();
  private destroyed = false;
  private lastIncludeLocal = false;
  private resizeObserver?: ResizeObserver;
  private resizeTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      if (this.resizeTimer) {
        clearTimeout(this.resizeTimer);
      }
      this.resizeObserver?.disconnect();
      this.highlightLayer?.remove();
      for (const group of this.renderedLayers.values()) {
        group.remove();
      }
      this.map?.remove();
      this.map = undefined;
    });

    afterNextRender(async () => {
      const L = await import('leaflet');
      if (this.destroyed) {
        return;
      }
      this.leaflet = L;

      const center = this.manifest()?.defaultCenter ?? FALLBACK_CENTER;
      const zoom = this.manifest()?.defaultZoom ?? FALLBACK_ZOOM;
      this.renderer = L.canvas({ padding: 0.5 });
      const map = L.map(this.mapContainer().nativeElement, { renderer: this.renderer }).setView(
        center as unknown as LatLngExpression,
        zoom,
      );

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      this.map = map;
      this.mapReady.set(true);

      this.dataService
        .ensureManifest()
        .then((manifest) => {
          if (!this.map) {
            return;
          }
          this.map.fitBounds(manifest.mainBounds as unknown as LatLngBoundsExpression, {
            padding: [20, 20],
          });
        })
        .catch(() => undefined);

      this.resizeTimer = setTimeout(() => {
        if (!this.destroyed) {
          map.invalidateSize();
        }
      }, 150);
      this.resizeObserver =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              if (!this.destroyed) {
                map.invalidateSize();
              }
            })
          : undefined;
      this.resizeObserver?.observe(this.mapContainer().nativeElement);
    });

    effect(() => {
      const manifest = this.manifest();
      const visible = this.mapLayerService.visibleLayerIds();
      const includeLocal = this.mapLayerService.includeLocal();

      if (!this.mapReady() || !this.map || !manifest) {
        return;
      }

      if (includeLocal !== this.lastIncludeLocal) {
        this.lastIncludeLocal = includeLocal;
        this.removeAllLayers();
      }

      if (visible.size === 0) {
        this.removeAllLayers();
        return;
      }

      void this.syncLayers(manifest, visible);
    });

    effect(() => {
      const focus = this.dataService.focusRequest();
      if (!this.mapReady() || !this.map || !focus) {
        return;
      }

      if (focus.bounds) {
        this.map.fitBounds(focus.bounds as unknown as LatLngBoundsExpression, {
          maxZoom: 19,
          padding: [30, 30],
        });
      } else {
        this.map.setView(focus.center as unknown as LatLngExpression, 18);
      }
    });

    effect(() => {
      const selected = this.dataService.selectedFeature();
      if (!this.mapReady() || !this.map) {
        return;
      }

      this.highlightLayer?.remove();
      this.highlightLayer = undefined;

      if (!selected || !selected.feature.geometry) {
        return;
      }

      const isLocal = selected.feature.properties['_geo'] === false;
      if (isLocal && selected.layer.geoCount > 0) {
        return;
      }

      const L = this.leaflet;
      if (!L) {
        return;
      }

      this.highlightLayer = L.geoJSON(selected.feature as unknown as GeoJsonObject, {
        style: () => ({
          renderer: this.renderer,
          color: '#f97316',
          weight: 3,
          opacity: 1,
          fillColor: '#f97316',
          fillOpacity: 0.25,
        }),
        pointToLayer: (_feature, latlng) =>
          L.circleMarker(latlng, {
            radius: 7,
            color: '#f97316',
            weight: 3,
            fillColor: '#f97316',
            fillOpacity: 0.4,
          }),
      }).addTo(this.map);
      this.highlightLayer.bringToFront();
    });
  }

  fitActiveLayers(): void {
    const L = this.leaflet;
    if (!L || !this.map) {
      return;
    }

    if (this.renderedLayers.size === 0) {
      const manifest = this.manifest();
      if (manifest) {
        this.map.fitBounds(manifest.mainBounds as unknown as LatLngBoundsExpression, {
          padding: [20, 20],
        });
      }
      return;
    }

    const bounds = L.latLngBounds([]);
    for (const group of this.renderedLayers.values()) {
      const groupBounds = group.getBounds();
      if (groupBounds.isValid()) {
        bounds.extend(groupBounds);
      }
    }

    if (bounds.isValid()) {
      this.map.fitBounds(bounds, { maxZoom: 18, padding: [20, 20] });
    }
  }

  private async syncLayers(
    manifest: CatastroManifest,
    visible: ReadonlySet<string>,
  ): Promise<void> {
    for (const [id, group] of [...this.renderedLayers]) {
      if (!visible.has(id)) {
        group.remove();
        this.renderedLayers.delete(id);
      }
    }

    const pending = [...visible].filter(
      (id) => !this.renderedLayers.has(id) && !this.loadingLayers.has(id),
    );

    for (const id of pending) {
      const layer = manifest.layers.find((candidate) => candidate.id === id);
      if (!layer) {
        continue;
      }

      this.loadingLayers.add(id);
      this.loading.set(true);
      this.loadError.set(null);

      try {
        const collection = await this.dataService.loadLayer(layer);

        if (!this.map || !this.mapLayerService.visibleLayerIds().has(id)) {
          continue;
        }

        const group = this.createLayer(collection, layer);
        group.addTo(this.map);
        this.renderedLayers.set(id, group);

        if (layer.geoCount === 0 && !this.hasVisibleGeoLayer(manifest)) {
          const bounds = group.getBounds();
          if (bounds.isValid()) {
            this.map.fitBounds(bounds, { maxZoom: 18, padding: [20, 20] });
          }
        }
      } catch (error: unknown) {
        this.loadError.set(
          error instanceof Error ? error.message : `No se pudo cargar la capa ${layer.name}.`,
        );
      } finally {
        this.loadingLayers.delete(id);
        this.loading.set(this.loadingLayers.size > 0);
      }
    }
  }

  private hasVisibleGeoLayer(manifest: CatastroManifest): boolean {
    const visible = this.mapLayerService.visibleLayerIds();
    return manifest.layers.some((layer) => visible.has(layer.id) && layer.geoCount > 0);
  }

  private createLayer(collection: CatastroFeatureCollection, layer: CatastroLayer): LeafletGeoJSON {
    const L = this.leaflet;
    if (!L) {
      throw new Error('Leaflet no estÃ¡ disponible.');
    }

    const isLocalOnly = layer.geoCount === 0;

    return L.geoJSON(collection as unknown as GeoJsonObject, {
      filter: (feature) =>
        isLocalOnly || this.mapLayerService.includeLocal() || feature.properties?.['_geo'] === true,
      style: (feature) => this.styleFor(feature as Feature | undefined, layer, isLocalOnly),
      pointToLayer: (feature, latlng) => this.createPoint(feature, latlng, layer),
      onEachFeature: (feature, leafletLayer) => {
        const label = labelFor(feature);
        if (label) {
          leafletLayer.bindTooltip(label, {
            sticky: true,
            direction: 'top',
            opacity: 0.95,
          });
        }

        leafletLayer.on('click', (event: LeafletMouseEvent) => {
          event.originalEvent?.stopPropagation();
          this.dataService.selectFeature(feature as unknown as CatastroFeature, layer, true);
        });
      },
    });
  }

  private createPoint(
    feature: Feature,
    latlng: import('leaflet').LatLng,
    layer: CatastroLayer,
  ): CircleMarker {
    const L = this.leaflet;
    if (!L) {
      throw new Error('Leaflet no estÃ¡ disponible.');
    }

    const color = categoryColor(layer.category);
    const hasText = labelFor(feature).length > 0;

    return L.circleMarker(latlng, {
      radius: hasText ? 2.5 : 3.5,
      color,
      weight: 1,
      opacity: 0.9,
      fillColor: color,
      fillOpacity: 0.85,
      renderer: this.renderer as Canvas | undefined,
    });
  }

  private styleFor(
    feature: Feature | undefined,
    layer: CatastroLayer,
    isLocalOnly: boolean,
  ): PathOptions {
    const color = categoryColor(layer.category);
    const geometryType = feature?.geometry?.type;

    if (geometryType === 'Polygon' || geometryType === 'MultiPolygon') {
      return {
        renderer: this.renderer,
        color,
        weight: isLocalOnly ? 0.6 : 1,
        opacity: 0.9,
        fillColor: color,
        fillOpacity: isLocalOnly ? 0.08 : 0.16,
      };
    }

    return {
      renderer: this.renderer,
      color,
      weight: layer.name === 'A-ROOF-PATT' ? 0.4 : isLocalOnly ? 0.6 : 1.1,
      opacity: 0.85,
      fillOpacity: 0,
    };
  }

  private removeAllLayers(): void {
    for (const group of this.renderedLayers.values()) {
      group.remove();
    }
    this.renderedLayers.clear();
  }
}
