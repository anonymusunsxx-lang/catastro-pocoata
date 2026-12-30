import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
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
  clearSelection: () => undefined,
};

describe('App', () => {
  let restoreSession: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    restoreSession = vi.fn().mockResolvedValue(false);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: CatastroDataService, useValue: dataStub },
        {
          provide: AuthService,
          useValue: {
            isLoggedIn: signal(false).asReadonly(),
            restoreSession,
          },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('restaura la sesión al arrancar y renderiza el router-outlet', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(restoreSession).toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('router-outlet')).toBeTruthy();
  });
});
