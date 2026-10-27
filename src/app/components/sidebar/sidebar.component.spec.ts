import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapLayerService } from '../../services/map-layer.service';
import { SidebarComponent } from './sidebar.component';

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;
  let mapLayerService: MapLayerService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    mapLayerService = TestBed.inject(MapLayerService);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('selectLayer() delega en el servicio', () => {
    component.selectLayer('riesgos');
    expect(mapLayerService.activeLayer()).toBe('riesgos');
  });

  it('marca la capa activa con bg-blue-600', async () => {
    component.selectLayer('suelos');
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const activos = compiled.querySelectorAll('button.bg-blue-600');
    expect(activos).toHaveLength(1);
    expect(activos[0].textContent).toContain('Uso de Suelos');
  });
});
