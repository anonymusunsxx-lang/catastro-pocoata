import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { CatastroManifest } from '../../data/catastro.types';
import { CatastroDataService } from '../../services/catastro-data.service';
import { MapLayerService } from '../../services/map-layer.service';
import { SidebarComponent } from './sidebar.component';

const manifest: CatastroManifest = {
  name: 'Pocoata',
  source: 'test',
  crs: 'EPSG:32719',
  totalCount: 12,
  searchIndex: 'search-index.json',
  mainBounds: [
    [-18.71, -66.17],
    [-18.69, -66.14],
  ],
  defaultCenter: [-18.7034, -66.1661],
  defaultZoom: 16,
  layers: [
    {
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
    },
    {
      index: 2,
      id: 'layer-2-a-roof-patt',
      name: 'A-ROOF-PATT',
      label: 'A-ROOF-PATT',
      category: 'Arquitectura',
      file: 'layers/layer-2-a-roof-patt.geojson',
      count: 2,
      geoCount: 0,
      localCount: 2,
      types: ['LineString'],
    },
  ],
};

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;
  let mapLayerService: MapLayerService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        {
          provide: CatastroDataService,
          useValue: {
            manifest: signal(manifest).asReadonly(),
            loadingManifest: signal(false).asReadonly(),
            manifestError: signal<string | null>(null).asReadonly(),
            ensureManifest: () => Promise.resolve(manifest),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    mapLayerService = TestBed.inject(MapLayerService);
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('muestra las capas del manifiesto', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('5_PREDIOS');
    expect(compiled.textContent).toContain('A-ROOF-PATT');
  });

  it('toggle() delega en el servicio', () => {
    component.toggle('layer-1-5-predios');
    expect(mapLayerService.isVisible('layer-1-5-predios')).toBe(true);
  });

  it('activateCatastro() activa solo capas georreferenciadas de catastro', () => {
    component.activateCatastro();
    expect(mapLayerService.isVisible('layer-1-5-predios')).toBe(true);
    expect(mapLayerService.isVisible('layer-2-a-roof-patt')).toBe(false);
  });

  it('filtra capas por texto', () => {
    const input = document.createElement('input');
    input.value = 'roof';
    component.setQuery({ target: input } as unknown as Event);
    expect(component.grupos()).toHaveLength(1);
    expect(component.grupos()[0].capas[0].name).toBe('A-ROOF-PATT');
  });
});
