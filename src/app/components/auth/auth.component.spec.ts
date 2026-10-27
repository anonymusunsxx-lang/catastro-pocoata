import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { AuthComponent } from './auth.component';

describe('AuthComponent', () => {
  let component: AuthComponent;
  let fixture: ComponentFixture<AuthComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuthComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AuthComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('marca el formulario como inválido con correo incorrecto', () => {
    component.form.setValue({ usuario: 'no-es-un-correo', password: 'secreta' });
    expect(component.form.controls.usuario.hasError('email')).toBe(true);
    expect(component.form.invalid).toBe(true);
  });

  it('no imprime credenciales si el formulario es inválido', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    component.onSubmit();

    expect(log).not.toHaveBeenCalled();
    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(false);
    log.mockRestore();
  });

  it('imprime credenciales al enviar un formulario válido', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    component.form.setValue({ usuario: 'ana@example.com', password: 'secreta' });
    component.onSubmit();

    expect(log).toHaveBeenCalledWith('Credenciales de acceso:', {
      usuario: 'ana@example.com',
      password: 'secreta',
    });
    expect(TestBed.inject(AuthService).isLoggedIn()).toBe(true);
    log.mockRestore();
  });
});
