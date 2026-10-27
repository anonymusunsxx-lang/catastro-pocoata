import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BusquedaCatastro, SearchFormComponent } from './search-form.component';

describe('SearchFormComponent', () => {
  let component: SearchFormComponent;
  let fixture: ComponentFixture<SearchFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SearchFormComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SearchFormComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('no muestra el mapa ni emite búsqueda si los campos están vacíos', () => {
    let busqueda: BusquedaCatastro | undefined;
    component.search.subscribe((valor) => (busqueda = valor));

    component.onSubmit();

    expect(component.showMap()).toBe(false);
    expect(busqueda).toBeUndefined();
  });

  it('muestra el mapa y emite los valores con un formulario válido', () => {
    let busqueda: BusquedaCatastro | undefined;
    component.search.subscribe((valor) => (busqueda = valor));

    component.form.setValue({
      codigoCatastral: '9872023VH5797S0001WX',
      direccion: 'Calle Mayor 1, Madrid',
    });
    component.onSubmit();

    expect(component.showMap()).toBe(true);
    expect(busqueda).toEqual({
      codigoCatastral: '9872023VH5797S0001WX',
      direccion: 'Calle Mayor 1, Madrid',
    });
  });

  it('encuentra un lote ficticio por código catastral y expone sus coordenadas', () => {
    component.form.setValue({
      codigoCatastral: '5-6-7',
      direccion: 'Av. Mariscal Santa Cruz #1230',
    });
    component.onSubmit();

    expect(component.loteEncontrado()?.id).toBe('5-6-7');
    expect(component.loteEncontrado()?.propietario).toBe('Juan Carlos Mamani');
    expect(component.coordsLote()).toEqual([-16.4897, -68.1193]);
  });

  it('encuentra un lote por dirección aunque el código no coincida', () => {
    component.form.setValue({
      codigoCatastral: '0000',
      direccion: 'calle mercado esq. socabaya',
    });
    component.onSubmit();

    expect(component.loteEncontrado()?.id).toBe('5-6-8');
  });

  it('deja el lote en null si no hay coincidencias', () => {
    component.form.setValue({
      codigoCatastral: '999-9-9',
      direccion: 'Dirección inexistente',
    });
    component.onSubmit();

    expect(component.showMap()).toBe(true);
    expect(component.loteEncontrado()).toBeNull();
    expect(component.coordsLote()).toBeNull();
  });
});
