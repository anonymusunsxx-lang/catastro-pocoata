import { inject, Injectable, signal } from '@angular/core';
import type {
  CatastroFeature,
  CatastroFeatureCollection,
  CatastroFocus,
  CatastroLayer,
  CatastroManifest,
  CatastroSearchIndex,
  CatastroSearchResult,
  SelectedCatastroFeature,
} from '../data/catastro.types';
import { centerOfBounds, featureBounds } from '../data/catastro-geometry';
import { MapLayerService } from './map-layer.service';

const DATA_ROOT = 'data/pocoata';

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

@Injectable({
  providedIn: 'root',
})
export class CatastroDataService {
  private readonly mapLayerService = inject(MapLayerService);

  private readonly manifestSignal = signal<CatastroManifest | null>(null);
  private readonly manifestErrorSignal = signal<string | null>(null);
  private readonly loadingManifestSignal = signal(false);

  private readonly selectedSignal = signal<SelectedCatastroFeature | null>(null);
  private readonly focusSignal = signal<CatastroFocus | null>(null);

  readonly manifest = this.manifestSignal.asReadonly();
  readonly manifestError = this.manifestErrorSignal.asReadonly();
  readonly loadingManifest = this.loadingManifestSignal.asReadonly();
  readonly selectedFeature = this.selectedSignal.asReadonly();
  readonly focusRequest = this.focusSignal.asReadonly();

  private manifestPromise?: Promise<CatastroManifest>;
  private searchIndexPromise?: Promise<CatastroSearchIndex>;
  private readonly layerPromises = new Map<string, Promise<CatastroFeatureCollection>>();
  private readonly layerFeatures = new Map<string, Map<string, CatastroFeature>>();

  ensureManifest(): Promise<CatastroManifest> {
    const current = this.manifestSignal();
    if (current) {
      return Promise.resolve(current);
    }

    if (!this.manifestPromise) {
      this.loadingManifestSignal.set(true);
      this.manifestPromise = fetch(`${DATA_ROOT}/manifest.json`)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`No se pudo cargar el manifiesto (${response.status}).`);
          }
          return response.json() as Promise<CatastroManifest>;
        })
        .then((manifest) => {
          this.manifestSignal.set(manifest);
          this.manifestErrorSignal.set(null);
          return manifest;
        })
        .catch((error: unknown) => {
          this.manifestPromise = undefined;
          this.manifestErrorSignal.set(
            error instanceof Error ? error.message : 'No se pudo cargar el manifiesto.',
          );
          throw error;
        })
        .finally(() => {
          this.loadingManifestSignal.set(false);
        });
    }

    return this.manifestPromise;
  }

  async loadLayer(layer: CatastroLayer): Promise<CatastroFeatureCollection> {
    const cached = this.layerPromises.get(layer.id);
    if (cached) {
      return cached;
    }

    const promise = fetch(`${DATA_ROOT}/${layer.file}`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`No se pudo cargar la capa ${layer.name} (${response.status}).`);
        }
        return response.json() as Promise<CatastroFeatureCollection>;
      })
      .then((collection) => {
        const features = new Map<string, CatastroFeature>();
        for (const feature of collection.features) {
          const key = feature.properties['_id'] ?? feature.id;
          if (key) {
            features.set(key, feature);
          }
        }
        this.layerFeatures.set(layer.id, features);
        return collection;
      })
      .catch((error: unknown) => {
        this.layerPromises.delete(layer.id);
        throw error;
      });

    this.layerPromises.set(layer.id, promise);
    return promise;
  }

  async loadSearchIndex(): Promise<CatastroSearchIndex> {
    if (!this.searchIndexPromise) {
      this.searchIndexPromise = fetch(`${DATA_ROOT}/search-index.json`)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`No se pudo cargar el Ã­ndice de bÃºsqueda (${response.status}).`);
          }
          return response.json() as Promise<CatastroSearchIndex>;
        })
        .catch((error: unknown) => {
          this.searchIndexPromise = undefined;
          throw error;
        });
    }

    return this.searchIndexPromise;
  }

  async search(codigo: string, direccion: string): Promise<CatastroSearchResult[]> {
    const code = normalizar(codigo);
    const address = normalizar(direccion);

    if (!code && !address) {
      return [];
    }

    const [manifest, index] = await Promise.all([this.ensureManifest(), this.loadSearchIndex()]);
    const results: CatastroSearchResult[] = [];

    for (const item of index.items) {
      const [handle, layerIndex, searchText, label, lat, lng, geo, geometryType] = item;
      const layer = manifest.layers[layerIndex];
      if (!layer) {
        continue;
      }

      const normalizedHandle = normalizar(handle);
      const normalizedText = normalizar(searchText);
      let score = 0;
      let matches = false;

      if (code) {
        if (normalizedHandle === code) {
          score += 120;
          matches = true;
        } else if (normalizedHandle.includes(code)) {
          score += 70;
          matches = true;
        } else if (normalizedText.includes(code)) {
          score += 50;
          matches = true;
        }
      }

      if (address) {
        if (normalizedText.includes(address)) {
          score += 60;
          matches = true;
        } else {
          const tokens = address.split(' ').filter((token) => token.length > 0);
          if (tokens.length > 1 && tokens.every((token) => normalizedText.includes(token))) {
            score += 35;
            matches = true;
          }
        }
      }

      if (!matches) {
        continue;
      }

      results.push({
        handle,
        layerIndex,
        layer,
        label: label || layer.name,
        searchText,
        lat,
        lng,
        geo: geo === 1,
        geometryType,
        score,
      });
    }

    results.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.label.localeCompare(b.label, 'es');
    });

    return results.slice(0, 80);
  }

  async selectSearchResult(result: CatastroSearchResult): Promise<void> {
    this.mapLayerService.activateLayer(result.layer.id);
    const collection = await this.loadLayer(result.layer);
    const feature =
      this.layerFeatures.get(result.layer.id)?.get(result.handle) ??
      collection.features.find((candidate) => candidate.properties['_id'] === result.handle) ??
      collection.features.find((candidate) => candidate.id === result.handle);

    if (!feature) {
      return;
    }

    this.selectFeature(feature, result.layer, true);
  }

  selectFeature(feature: CatastroFeature, layer: CatastroLayer, focus = true): void {
    this.selectedSignal.set({ feature, layer });

    if (!focus) {
      return;
    }

    const isLocal = feature.properties['_geo'] === false;
    if (isLocal && layer.geoCount > 0) {
      this.focusSignal.set(null);
      return;
    }

    const bounds = featureBounds(feature);
    if (!bounds) {
      this.focusSignal.set(null);
      return;
    }

    this.focusSignal.set({
      center: centerOfBounds(bounds),
      bounds,
    });
  }

  clearSelection(): void {
    this.selectedSignal.set(null);
    this.focusSignal.set(null);
  }
}
