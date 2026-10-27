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
    service.toggleLayer('predios');
    expect(service.isVisible('predios')).toBe(true);
    expect(service.hasVisibleLayers()).toBe(true);

    service.toggleLayer('predios');
    expect(service.isVisible('predios')).toBe(false);
  });

  it('activateLayer() no duplica capas', () => {
    service.activateLayer('manzanas');
    service.activateLayer('manzanas');
    expect(service.visibleLayerIds().size).toBe(1);
  });

  it('includeLocal arranca desactivado y se puede cambiar', () => {
    expect(service.includeLocal()).toBe(false);
    service.setIncludeLocal(true);
    expect(service.includeLocal()).toBe(true);
  });

  it('setLayers() y clear() reemplazan el conjunto', () => {
    service.setLayers(['a', 'b', 'c']);
    expect(service.visibleLayerIds().size).toBe(3);

    service.clear();
    expect(service.visibleLayerIds().size).toBe(0);
  });
});
