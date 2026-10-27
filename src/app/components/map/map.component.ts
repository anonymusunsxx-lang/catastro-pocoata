import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { CircleMarker, Map as LeafletMap } from 'leaflet';

const DEFAULT_CENTER: readonly [number, number] = [-16.4897, -68.1193];

function toLatLng(coords: readonly [number, number]): [number, number] {
  return [coords[0], coords[1]];
}

@Component({
  selector: 'app-map',
  templateUrl: './map.component.html',
  styleUrl: './map.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapComponent {
  readonly coords = input<readonly [number, number] | null>(null);

  private readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');
  private readonly destroyRef = inject(DestroyRef);
  private readonly mapReady = signal(false);

  private map?: LeafletMap;
  private marker?: CircleMarker;

  constructor() {
    afterNextRender(async () => {
      const L = await import('leaflet');
      const center = this.coords() ?? DEFAULT_CENTER;

      const map = L.map(this.mapContainer().nativeElement).setView(toLatLng(center), 15);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      this.marker = L.circleMarker(toLatLng(center), {
        radius: 8,
        color: '#2563eb',
        fillColor: '#2563eb',
        fillOpacity: 0.8,
      }).addTo(map);

      this.map = map;
      this.mapReady.set(true);

      const resizeTimer = setTimeout(() => map.invalidateSize(), 150);

      this.destroyRef.onDestroy(() => {
        clearTimeout(resizeTimer);
        map.remove();
      });
    });

    effect(() => {
      const coords = this.coords();
      if (!this.mapReady() || !coords || !this.map || !this.marker) {
        return;
      }

      this.map.setView(toLatLng(coords), 16);
      this.marker.setLatLng(toLatLng(coords));
    });
  }
}
