import { TestBed } from '@angular/core/testing';
import type { CatastroFeature, CatastroLayer } from '../data/catastro.types';
import { CapaService } from './capa.service';
import { CatastroDataService } from './catastro-data.service';

const layer: CatastroLayer = {
  index: 1,
  id: 'layer-1-5-predios',
  name: '5_PREDIOS',
  label: '5_PREDIOS',
  category: 'Catastro',
  file: 'layers/layer-1-5-predios.geojson',
  count: 10,
  geoCount: 8,
  localCount: 2,
  types: ['Polygon'],
};

const feature: CatastroFeature = {
  type: 'Feature',
  properties: { _geo: true },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-66.17, -18.71],
        [-66.16, -18.71],
        [-66.16, -18.7],
        [-66.17, -18.7],
        [-66.17, -18.71],
      ],
    ],
  },
};

describe('CatastroDataService - selección y foco del mapa', () => {
  let service: CatastroDataService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CatastroDataService,
        {
          provide: CapaService,
          useValue: {
            getCapaByName: vi.fn().mockReturnValue(undefined),
            getCollection: vi.fn().mockResolvedValue({ type: 'FeatureCollection', features: [] }),
          },
        },
      ],
    });
    service = TestBed.inject(CatastroDataService);
  });

  it('no genera solicitud de foco al seleccionar sin indicar enfoque (clic directo)', () => {
    service.selectFeature(feature, layer);

    expect(service.selectedFeature()?.feature).toBe(feature);
    expect(service.focusRequest()).toBeNull();
  });

  it('no genera solicitud de foco cuando el clic directo pasa focusMap = false', () => {
    service.selectFeature(feature, layer, false);

    expect(service.selectedFeature()?.feature).toBe(feature);
    expect(service.focusRequest()).toBeNull();
  });

  it('sí genera solicitud de foco para la búsqueda externa (focusMap = true)', () => {
    service.selectFeature(feature, layer, true);

    const focus = service.focusRequest();
    expect(focus?.bounds).toEqual([
      [-18.71, -66.17],
      [-18.7, -66.16],
    ]);
    expect(focus?.center[0]).toBeCloseTo(-18.705);
    expect(focus?.center[1]).toBeCloseTo(-66.165);
  });

  it('un clic directo posterior limpia el foco de una búsqueda anterior', () => {
    service.selectFeature(feature, layer, true);
    expect(service.focusRequest()).not.toBeNull();

    service.selectFeature(feature, layer, false);

    expect(service.focusRequest()).toBeNull();
  });

  it('clearSelection() limpia la selección y el foco', () => {
    service.selectFeature(feature, layer, true);
    service.clearSelection();

    expect(service.selectedFeature()).toBeNull();
    expect(service.focusRequest()).toBeNull();
  });
});
