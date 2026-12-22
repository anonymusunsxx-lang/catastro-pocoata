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
  CatastroFocus,
  CatastroLayer,
} from '../../data/catastro.types';
import { CatastroDataService } from '../../services/catastro-data.service';
import { CapaService } from '../../services/capa.service';
import type { Capa } from '../../services/capa.service';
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
  private readonly capaService = inject(CapaService);
  private readonly mapLayerService = inject(MapLayerService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');
  private readonly mapReady = signal(false);
  private readonly loading = signal(false);
  private readonly loadError = signal<string | null>(null);

  readonly manifest = this.dataService.manifest;
  readonly visibleLayerCount = computed(() => this.mapLayerService.visibleLayerIds().size);
  readonly includeLocal = this.mapLayerService.includeLocal;

  private leaflet?: typeof import('leaflet');
  private map?: LeafletMap;
  private renderer?: Renderer;
  private highlightLayer?: LeafletGeoJSON;
  private readonly renderedLayers = new Map<number, LeafletGeoJSON>();
  private readonly loadingLayers = new Set<number>();
  private destroyed = false;
  private lastIncludeLocal = false;
  private resizeObserver?: ResizeObserver;
  private resizeTimer?: ReturnType<typeof setTimeout>;
  private selectionResizeTimer?: ReturnType<typeof setTimeout>;
  private lastFocusRequest: CatastroFocus | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      if (this.resizeTimer) {
        clearTimeout(this.resizeTimer);
      }
      if (this.selectionResizeTimer) {
        clearTimeout(this.selectionResizeTimer);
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
      // En producción (esbuild) el import dinámico puede exponer Leaflet como
      // namespace o como default; se normaliza para evitar "canvas is not a function".
      const leafletModule = await import('leaflet');
      const L = ((leafletModule as any).default ?? leafletModule) as typeof import('leaflet');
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
          map.invalidateSize({ pan: false });
        }
      }, 150);
      this.resizeObserver =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              if (!this.destroyed) {
                // `pan: false`: recalcula el tamaño sin desplazar la vista
                // cuando el contenedor cambia (p. ej. al abrirse el panel).
                map.invalidateSize({ pan: false });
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

      void this.syncLayers(visible);
    });

    effect(() => {
      const focus = this.dataService.focusRequest();
      if (!this.mapReady() || !this.map || !focus) {
        return;
      }

      // Evita reprocesar la misma solicitud de foco (p. ej. si el efecto se
      // vuelve a ejecutar por `mapReady`): el mapa solo se mueve ante una
      // búsqueda externa nueva, nunca ante un clic directo sobre el mapa.
      if (focus === this.lastFocusRequest) {
        return;
      }
      this.lastFocusRequest = focus;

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

      // Al abrirse/actualizarse el panel derecho el layout puede cambiar:
      // refresca el tamaño de Leaflet sin desplazar la vista.
      this.refreshMapSizeWithoutMoving();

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

  /**
   * Recalcula el tamaño del mapa tras cambiar la selección/panel derecho,
   * dentro de un `setTimeout(..., 50)` y con `pan: false` para no desplazar
   * ni mover la vista actual.
   */
  private refreshMapSizeWithoutMoving(): void {
    if (this.selectionResizeTimer) {
      clearTimeout(this.selectionResizeTimer);
    }

    this.selectionResizeTimer = setTimeout(() => {
      this.selectionResizeTimer = undefined;
      if (!this.destroyed && this.map) {
        this.map.invalidateSize({ pan: false });
      }
    }, 50);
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

  private async syncLayers(visible: ReadonlySet<number>): Promise<void> {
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
      const capa = this.capaService.getCapa(id);
      if (!capa) {
        continue;
      }

      this.loadingLayers.add(id);
      this.loading.set(true);
      this.loadError.set(null);

      try {
        const collection = await this.capaService.getCollection(id);

        if (!this.map || !this.mapLayerService.visibleLayerIds().has(id)) {
          continue;
        }

        const group = this.createLayer(collection, capa);
        group.addTo(this.map);
        this.renderedLayers.set(id, group);
      } catch (error: unknown) {
        this.loadError.set(
          error instanceof Error ? error.message : `No se pudo cargar la capa ${capa.name}.`,
        );
      } finally {
        this.loadingLayers.delete(id);
        this.loading.set(this.loadingLayers.size > 0);
      }
    }
  }

  private createLayer(
    collection: CatastroFeatureCollection,
    capa: Capa,
  ): LeafletGeoJSON {
    const L = this.leaflet;
    if (!L) {
      throw new Error('Leaflet no está disponible.');
    }

    return L.geoJSON(collection as unknown as GeoJsonObject, {
      filter: (feature) =>
        this.mapLayerService.includeLocal() || feature.properties?.['_geo'] === true,
      style: (feature) => this.styleFor(feature as Feature | undefined, capa),
      pointToLayer: (feature, latlng) => this.createPoint(feature, latlng, capa),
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
          // Clic directo sobre el mapa: seleccionar SIN enfocar.
          // No se ejecuta fitBounds/flyTo/panTo/setView aquí, para que la
          // vista no salte a otro lugar debajo del cursor. El enfoque
          // (`fitBounds`/`setView`) queda solo para la búsqueda externa.
          this.dataService.selectFeature(
            feature as unknown as CatastroFeature,
            capa as unknown as CatastroLayer,
            false,
          );
        });
      },
    });
  }

  private createPoint(
    feature: Feature,
    latlng: import('leaflet').LatLng,
    capa: Capa,
  ): CircleMarker {
    const L = this.leaflet;
    if (!L) {
      throw new Error('Leaflet no está disponible.');
    }

    const color = categoryColor(capa.category);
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

  private styleFor(feature: Feature | undefined, capa: Capa): PathOptions {
    const L = this.leaflet;
    if (!L) {
      throw new Error('Leaflet no está disponible.');
    }

    const color = categoryColor(capa.category);
    const geometryType = feature?.geometry?.type;

    if (geometryType === 'Polygon' || geometryType === 'MultiPolygon') {
      return {
        renderer: this.renderer,
        color,
        weight: 1,
        opacity: 0.9,
        fillColor: color,
        fillOpacity: 0.16,
      };
    }

    return {
      renderer: this.renderer,
      color,
      weight: capa.name === 'A-ROOF-PATT' ? 0.4 : 1.1,
      opacity: 0.85,
      fillColor: undefined,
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
