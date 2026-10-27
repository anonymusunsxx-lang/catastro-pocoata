import { computed, Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class MapLayerService {
  private readonly currentLayers = signal<ReadonlySet<string>>(new Set<string>());
  private readonly currentIncludeLocal = signal(false);

  readonly visibleLayerIds = this.currentLayers.asReadonly();
  readonly hasVisibleLayers = computed(() => this.currentLayers().size > 0);
  readonly includeLocal = this.currentIncludeLocal.asReadonly();

  isVisible(layerId: string): boolean {
    return this.currentLayers().has(layerId);
  }

  toggleLayer(layerId: string): void {
    const next = new Set(this.currentLayers());
    if (next.has(layerId)) {
      next.delete(layerId);
    } else {
      next.add(layerId);
    }
    this.currentLayers.set(next);
  }

  activateLayer(layerId: string): void {
    if (this.currentLayers().has(layerId)) {
      return;
    }
    const next = new Set(this.currentLayers());
    next.add(layerId);
    this.currentLayers.set(next);
  }

  setLayers(layerIds: Iterable<string>): void {
    this.currentLayers.set(new Set(layerIds));
  }

  clear(): void {
    this.currentLayers.set(new Set<string>());
  }

  setIncludeLocal(value: boolean): void {
    this.currentIncludeLocal.set(value);
  }
}
