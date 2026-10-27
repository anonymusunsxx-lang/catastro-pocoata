import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import type { CatastroLayer, CatastroSearchResult } from '../../data/catastro.types';
import { CatastroDataService } from '../../services/catastro-data.service';
import { SearchFormComponent } from './search-form.component';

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

const result: CatastroSearchResult = {
  handle: '256FF7',
  layerIndex: 1,
  layer,
  label: 'Predio 12',
  searchText: 'predio 12 5_predios 256ff7',
  lat: -18.7,
  lng: -66.16,
  geo: true,
  geometryType: 'Polygon',
  score: 120,
};

describe('SearchFormComponent', () => {
  let component: SearchFormComponent;
  let fixture: ComponentFixture<SearchFormComponent>;
  let searchMock: ReturnType<typeof vi.fn>;
  let selectMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    searchMock = vi.fn().mockResolvedValue([result]);
    selectMock = vi.fn().mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [SearchFormComponent],
      providers: [
        {
          provide: CatastroDataService,
          useValue: {
            search: searchMock,
            selectSearchResult: selectMock,
            clearSelection: vi.fn(),
            manifest: signal(null).asReadonly(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SearchFormComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('no busca si los dos campos están vacíos', async () => {
    component.onSubmit();
    await fixture.whenStable();

    expect(component.busquedaVacia()).toBe(true);
    expect(searchMock).not.toHaveBeenCalled();
  });

  it('busca con el código y expone los resultados', async () => {
    component.form.setValue({ codigoCatastral: '256FF7', direccion: '' });
    component.onSubmit();
    await fixture.whenStable();
    await Promise.resolve();

    expect(searchMock).toHaveBeenCalledWith('256FF7', '');
    expect(component.resultados()).toEqual([result]);
    expect(component.busquedaRealizada()).toBe(true);
  });

  it('selecciona un resultado y delega en el servicio', async () => {
    component.seleccionar(result);
    await fixture.whenStable();

    expect(selectMock).toHaveBeenCalledWith(result);
  });

  it('limpiar() borra el estado de búsqueda', () => {
    component.resultados.set([result]);
    component.busquedaRealizada.set(true);
    component.limpiar();

    expect(component.resultados()).toEqual([]);
    expect(component.busquedaRealizada()).toBe(false);
  });
});
