import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { AuthComponent } from './auth.component';

describe('AuthComponent', () => {
  let component: AuthComponent;
  let fixture: ComponentFixture<AuthComponent>;
  let login: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    login = vi.fn().mockResolvedValue({ id: 'user-1' });

    await TestBed.configureTestingModule({
      imports: [AuthComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: new Map() } } },
        { provide: AuthService, useValue: { login, restoreSession: () => Promise.resolve(false) } },
      ],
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

  it('no llama a login si el formulario es inválido', async () => {
    await component.onSubmit();

    expect(login).not.toHaveBeenCalled();
  });

  it('llama a login con correo y contraseña cuando el formulario es válido', async () => {
    component.form.setValue({ usuario: 'ana@example.com', password: 'secreta' });
    await component.onSubmit();

    expect(login).toHaveBeenCalledWith('ana@example.com', 'secreta');
    expect(component.errorAcceso()).toBeNull();
  });

  it('muestra el error devuelto por Supabase Auth', async () => {
    login.mockRejectedValueOnce(new Error('Invalid login credentials'));
    component.form.setValue({ usuario: 'ana@example.com', password: 'incorrecta' });
    await component.onSubmit();

    expect(component.errorAcceso()).toBe('Invalid login credentials');
  });
});
