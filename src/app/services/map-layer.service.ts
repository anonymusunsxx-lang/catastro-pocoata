import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class MapLayerService {
  private readonly currentLayer = signal('base');

  readonly activeLayer = this.currentLayer.asReadonly();

  setLayer(layer: string): void {
    this.currentLayer.set(layer);
  }
}
