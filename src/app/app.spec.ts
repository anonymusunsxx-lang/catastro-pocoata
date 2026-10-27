import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CatastroManifest } from './data/catastro.types';
import { App } from './app';
import { AuthService } from './services/auth.service';
import { CatastroDataService } from './services/catastro-data.service';

const manifest: CatastroManifest = {
  name: 'Pocoata',
  source: 'test',
  crs: 'EPSG:32719',
  totalCount: 0,
  searchIndex: 'search-index.json',
  mainBounds: [
    [-18.71, -66.17],
    [-18.69, -66.14],
  ],
  defaultCenter: [-18.7034, -66.1661],
  defaultZoom: 16,
  layers: [],
};

const dataStub = {
  manifest: signal(manifest).asReadonly(),
  loadingManifest: signal(false).asReadonly(),
  manifestError: signal<string | null>(null).asReadonly(),
  selectedFeature: signal(null).asReadonly(),
  focusRequest: signal(null).asReadonly(),
  ensureManifest: () => Promise.resolve(manifest),
  loadLayer: () => Promise.resolve({ type: 'FeatureCollection', features: [] }),
  clearSelection: () => undefined,
};

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: CatastroDataService, useValue: dataStub }],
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
    expect(compiled.querySelector('app-map')).toBeTruthy();
    expect(compiled.querySelector('app-feature-details')).toBeTruthy();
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
