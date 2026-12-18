import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import type { CatastroFeature } from '../../data/catastro.types';
import { CatastroDataService } from '../../services/catastro-data.service';
import { FichaCatastralPdfService } from '../../services/ficha-catastral-pdf.service';
import { SupabaseService } from '../../services/supabase';
import { FeatureDetailsComponent } from './feature-details.component';

const feature: CatastroFeature = {
  type: 'Feature',
  id: '123',
  properties: { EntityHandle: 'ABC123', _id: '123', _geo: true, Color: 7 },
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

const layer = {
  index: 1,
  id: 'layer-1',
  name: '5_PREDIOS',
  label: '5_PREDIOS',
  category: 'Catastro',
  file: 'layers/layer-1.geojson',
  count: 1,
  geoCount: 1,
  localCount: 0,
  types: ['Polygon'],
};

describe('FeatureDetailsComponent - Ficha Catastral', () => {
  let component: FeatureDetailsComponent;
  let fixture: ComponentFixture<FeatureDetailsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FeatureDetailsComponent],
      providers: [
        {
          provide: CatastroDataService,
          useValue: {
            selectedFeature: signal({ feature, layer }).asReadonly(),
            clearSelection: vi.fn(),
          },
        },
        {
          provide: SupabaseService,
          useValue: {
            getTableData: vi.fn().mockResolvedValue([]),
            getViviendaByElementoId: vi.fn().mockResolvedValue(null),
          },
        },
        { provide: FichaCatastralPdfService, useValue: { generar: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FeatureDetailsComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('muestra solo el título Ficha Catastral, sin la sección técnica superior', () => {
    const texto = fixture.nativeElement.textContent as string;

    expect(texto).toContain('Ficha Catastral');
    expect(texto).not.toContain('Todos los atributos originales del DWG');
    expect(texto).not.toContain('Ver atributos técnicos DWG');
    expect(texto).not.toContain('Superficie calculada del terreno');
    expect(texto).not.toContain('Coordenadas WGS84');
    expect(fixture.nativeElement.querySelector('details')).toBeNull();
    expect(fixture.nativeElement.querySelector('header h3')?.textContent).toContain(
      'Ficha Catastral',
    );
  });

  it('mantiene en memoria el centro y la superficie calculada para formulario/PDF', () => {
    expect(component.centro()).not.toBeNull();
    expect(component.superficieCalculada()).toBeGreaterThan(0);
  });

  it('renderiza las 4 secciones del acordeón y la barra de acciones fija', () => {
    const texto = fixture.nativeElement.textContent as string;

    expect(texto).toContain('1. Propietario y Documentación Legal');
    expect(texto).toContain('2. Datos del Predio y Avalúo');
    expect(texto).toContain('3. Deslindes y Colindancias');
    expect(fixture.nativeElement.querySelector('footer')).toBeTruthy();
    expect(texto).toContain('Guardar Ficha');
    expect(texto).toContain('Descargar Certificado PDF');
    expect(texto).toContain('Avalúo Total Estimado');
  });

  it('alternarSeccion() expande y contrae un bloque', () => {
    expect(component.seccionAbierta('colindancias')).toBe(false);
    component.alternarSeccion('colindancias');
    expect(component.seccionAbierta('colindancias')).toBe(true);
    component.alternarSeccion('colindancias');
    expect(component.seccionAbierta('colindancias')).toBe(false);
  });

  it('Lote Baldío deja Valor m² Construido en 0 y oculta ambientes', () => {
    component.formVivienda.update((draft) => ({ ...draft, valor_m2_construido: 1200 }));

    component.onTipoPropiedadSelect({ target: { value: 'Lote Baldío' } } as unknown as Event);
    fixture.detectChanges();

    expect(component.esLoteBaldio()).toBe(true);
    expect(component.formVivienda().valor_m2_construido).toBe(0);
    expect(fixture.nativeElement.querySelector('#vivienda-valor-construido')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('4. Ambientes Construidos');
  });

  it('calcula los m² del ambiente al instante y los incluye en el avalúo en vivo', () => {
    component.formVivienda.update((draft) => ({
      ...draft,
      tipo_propiedad: 'Vivienda Unifamiliar',
      metros_terreno: 100,
      valor_m2_terreno: 10,
      valor_m2_construido: 100,
    }));
    component.relacion.set({ ambientes: [] } as never);
    component.nuevaAmbiente.set({
      nombre_ambiente: 'Dormitorio',
      nivel_piso: 1,
      es_construido: true,
      largo: 3,
      ancho: 4,
      area_manual: null,
    });

    expect(component.areaNuevaAmbiente()).toBe(12);
    // Terreno: 100 × 10 = 1000 · Construido en edición: 12 × 100 = 1200.
    expect(component.resumenVivienda().avaluoTotal).toBe(2200);
  });
});
