import { TestBed } from '@angular/core/testing';
import { MapLayerService } from './map-layer.service';

describe('MapLayerService', () => {
  let service: MapLayerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MapLayerService);
  });

  it('se crea con activeLayer en "base"', () => {
    expect(service).toBeTruthy();
    expect(service.activeLayer()).toBe('base');
  });

  it('setLayer() actualiza activeLayer', () => {
    service.setLayer('satellite');
    expect(service.activeLayer()).toBe('satellite');
  });
});
