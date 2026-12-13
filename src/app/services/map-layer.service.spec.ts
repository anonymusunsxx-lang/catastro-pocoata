import { TestBed } from '@angular/core/testing';
import { MapLayerService } from './map-layer.service';

describe('MapLayerService', () => {
  let service: MapLayerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MapLayerService);
  });

  it('se crea sin capas visibles', () => {
    expect(service).toBeTruthy();
    expect(service.visibleLayerIds().size).toBe(0);
    expect(service.hasVisibleLayers()).toBe(false);
  });

  it('toggleLayer() activa y desactiva una capa', () => {
    service.toggleLayer(1);
    expect(service.isVisible(1)).toBe(true);
    expect(service.hasVisibleLayers()).toBe(true);

    service.toggleLayer(1);
    expect(service.isVisible(1)).toBe(false);
  });

  it('activateLayer() no duplica capas', () => {
    service.activateLayer(2);
    service.activateLayer(2);
    expect(service.visibleLayerIds().size).toBe(1);
  });

  it('includeLocal arranca desactivado y se puede cambiar', () => {
    expect(service.includeLocal()).toBe(false);
    service.setIncludeLocal(true);
    expect(service.includeLocal()).toBe(true);
  });

  it('setLayers() y clear() reemplazan el conjunto', () => {
    service.setLayers([1, 2, 3]);
    expect(service.visibleLayerIds().size).toBe(3);

    service.clear();
    expect(service.visibleLayerIds().size).toBe(0);
  });
});
