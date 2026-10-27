import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { AuthService } from './services/auth.service';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('muestra el login cuando no hay sesión', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-auth')).toBeTruthy();
    expect(compiled.querySelector('app-sidebar')).toBeNull();
    expect(compiled.querySelector('app-search-form')).toBeNull();
  });

  it('muestra el shell cuando hay sesión iniciada', async () => {
    TestBed.inject(AuthService).login();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-sidebar')).toBeTruthy();
    expect(compiled.querySelector('app-search-form')).toBeTruthy();
    expect(compiled.querySelector('app-auth')).toBeNull();
    expect(compiled.textContent).toContain('SIT - Sistema de Información Territorial');
  });

  it('vuelve al login al cerrar sesión', async () => {
    const authService = TestBed.inject(AuthService);
    authService.login();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    authService.logout();
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-auth')).toBeTruthy();
    expect(compiled.querySelector('app-sidebar')).toBeNull();
  });
});
