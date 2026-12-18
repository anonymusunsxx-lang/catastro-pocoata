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
import type { Capa } from './capa.service';
import { CapaService } from './capa.service';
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
  private readonly capaService = inject(CapaService);

  private readonly manifestSignal = signal<CatastroManifest | null>(null);
  private readonly manifestErrorSignal = signal<string | null>(null);
  private readonly loadingManifestSignal = signal(false);

  private readonly selectedSignal = signal<SelectedCatastroFeature | null>(null);
  private readonly focusSignal = signal<CatastroFocus | null>(null);
  private readonly tramitesTabRequestSignal = signal(0);

  readonly manifest = this.manifestSignal.asReadonly();
  readonly manifestError = this.manifestErrorSignal.asReadonly();
  readonly loadingManifest = this.loadingManifestSignal.asReadonly();
  readonly selectedFeature = this.selectedSignal.asReadonly();
  readonly focusRequest = this.focusSignal.asReadonly();
  /** Incrementa cuando la bandeja pide abrir la pestaña de trámites del panel. */
  readonly tramitesTabRequest = this.tramitesTabRequestSignal.asReadonly();

  private manifestPromise?: Promise<CatastroManifest>;
  private searchIndexPromise?: Promise<CatastroSearchIndex>;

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
    const capa = this.capaService.getCapaByName(result.layer.name);
    if (!capa) {
      return;
    }
    this.mapLayerService.activateLayer(capa.id);
    const collection = await this.capaService.getCollection(capa.id);
    const feature =
      collection.features.find((candidate) => candidate.properties['_id'] === result.handle) ??
      collection.features.find((candidate) => candidate.id === result.handle);

    if (!feature) {
      return;
    }

    this.selectFeature(feature, result.layer, true);
  }

  /**
   * Selecciona una entidad sin mover el mapa por defecto.
   *
   * Solo la búsqueda externa (`selectSearchResult`) pasa `focusMap = true`:
   * el clic directo sobre el mapa pasa `false` para que la vista no salte
   * a otro lugar debajo del cursor.
   */
  selectFeature(feature: CatastroFeature, layer: CatastroLayer, focusMap = false): void {
    this.selectedSignal.set({ feature, layer });

    if (!focusMap) {
      // Sin enfoque: limpia cualquier solicitud previa para que un efecto
      // de foco antiguo no vuelva a mover el mapa tras el clic.
      this.focusSignal.set(null);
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

  /**
   * Selecciona el predio asociado a un expediente por su `elemento_id`, activa
   * su capa y centra el mapa. Devuelve false cuando no encuentra la entidad.
   */
  async selectByElementoId(elementoId: number): Promise<boolean> {
    if (!Number.isFinite(elementoId)) {
      return false;
    }

    const candidatos = this.identificadores(elementoId);
    let capas = this.capaService.capas();
    if (!capas) {
      try {
        await this.capaService.loadCapas();
      } catch {
        return false;
      }
      capas = this.capaService.capas();
    }
    if (!capas) {
      return false;
    }

    const manifest = await this.ensureManifest().catch(() => null);

    for (const capa of capas) {
      let collection: CatastroFeatureCollection;
      try {
        collection = await this.capaService.getCollection(capa.id);
      } catch {
        continue;
      }

      const feature = collection.features.find((candidate) =>
        this.coincideIdentificador(candidate, candidatos),
      );
      if (!feature) {
        continue;
      }

      this.mapLayerService.activateLayer(capa.id);
      this.selectFeature(feature, this.layerPara(capa, manifest, collection), true);
      this.solicitarPestanaTramites();
      return true;
    }

    // Último recurso: el índice de búsqueda guarda el centro aproximado aunque
    // la geometría completa no esté disponible en la capa cargada.
    const index = await this.loadSearchIndex().catch(() => null);
    const item = index?.items.find((entry) => candidatos.includes(this.normalizarId(entry[0])));
    const layer = item && manifest ? manifest.layers[item[1]] : null;
    if (!item || !layer) {
      return false;
    }

    const [handle, , searchText, label, lat, lng, , geometryType] = item;
    const capa = this.capaService.getCapaByName(layer.name);
    if (capa) {
      this.mapLayerService.activateLayer(capa.id);
    }
    const feature: CatastroFeature = {
      type: 'Feature',
      id: handle,
      properties: {
        _id: handle,
        EntityHandle: handle,
        _geo: true,
        Layer: layer.name,
        Text: label || searchText,
        SubClasses: geometryType,
      },
      geometry: { type: 'Point', coordinates: [lng, lat] },
    };
    this.selectFeature(feature, { ...layer, geoCount: 0 }, true);
    this.solicitarPestanaTramites();
    return true;
  }

  private solicitarPestanaTramites(): void {
    this.tramitesTabRequestSignal.update((valor) => valor + 1);
  }

  private identificadores(elementoId: number): readonly string[] {
    const decimal = String(Math.trunc(elementoId));
    const hex = Math.trunc(elementoId).toString(16).toUpperCase();
    return [decimal, hex, hex.padStart(6, '0'), `0X${hex}`].map((valor) =>
      this.normalizarId(valor),
    );
  }

  private normalizarId(valor: string): string {
    return valor.trim().toUpperCase();
  }

  private coincideIdentificador(
    feature: CatastroFeature,
    candidatos: readonly string[],
  ): boolean {
    const valores = [
      feature.id,
      feature.properties['_id'],
      feature.properties['EntityHandle'],
      feature.properties['feature_id'],
      feature.properties['source_id'],
    ];
    return valores.some(
      (valor) =>
        valor !== null &&
        valor !== undefined &&
        candidatos.includes(this.normalizarId(String(valor))),
    );
  }

  private layerPara(
    capa: Capa,
    manifest: CatastroManifest | null,
    collection: CatastroFeatureCollection,
  ): CatastroLayer {
    const layer = manifest?.layers.find((item) => item.name === capa.name);
    if (layer) {
      // Con `geoCount: 0` el foco siempre centra el mapa, incluso si la entidad
      // tiene geometría local.
      return { ...layer, geoCount: 0 };
    }
    const geoCount = collection.features.filter(
      (feature) => feature.properties['_geo'] === true,
    ).length;
    return {
      index: 0,
      id: String(capa.id),
      name: capa.name,
      label: capa.name,
      category: capa.category,
      file: '',
      count: collection.features.length,
      geoCount: 0,
      localCount: collection.features.length - geoCount,
      types: [],
    };
  }

  clearSelection(): void {
    this.selectedSignal.set(null);
    this.focusSignal.set(null);
  }
}
