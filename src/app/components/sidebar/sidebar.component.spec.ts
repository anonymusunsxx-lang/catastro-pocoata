import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { Capa } from '../../services/capa.service';
import { CapaService } from '../../services/capa.service';
import { MapLayerService } from '../../services/map-layer.service';
import { SidebarComponent } from './sidebar.component';

const capas: Capa[] = [
  { id: 1, name: '5_PREDIOS', category: 'Catastro' },
  { id: 2, name: 'A-ROOF-PATT', category: 'Arquitectura' },
];

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;
  let mapLayerService: MapLayerService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        {
          provide: CapaService,
          useValue: {
            capas: signal(capas).asReadonly(),
            loading: signal(false).asReadonly(),
            error: signal<string | null>(null).asReadonly(),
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

  it('muestra las capas del servicio', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('5_PREDIOS');
    // El grupo Arquitectura queda colapsado por defecto (solo Catastro expandido).
    expect(compiled.textContent).not.toContain('A-ROOF-PATT');
  });

  it('toggle() delega en el servicio', () => {
    component.toggle(1);
    expect(mapLayerService.isVisible(1)).toBe(true);
  });

  it('activateCatastro() activa solo capas de categoria Catastro', () => {
    component.activateCatastro();
    expect(mapLayerService.isVisible(1)).toBe(true);
    expect(mapLayerService.isVisible(2)).toBe(false);
  });

  it('filtra capas por texto', () => {
    const input = document.createElement('input');
    input.value = 'roof';
    component.setQuery({ target: input } as unknown as Event);
    expect(component.grupos()).toHaveLength(1);
    expect(component.grupos()[0].capas[0].name).toBe('A-ROOF-PATT');
  });
});
