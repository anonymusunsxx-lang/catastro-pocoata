import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase';
import type { CatastroFeatureCollection } from '../data/catastro.types';

export interface Capa {
  readonly id: number;
  readonly name: string;
  readonly category: string;
}

@Injectable({
  providedIn: 'root',
})
export class CapaService {
  private readonly supabase = inject(SupabaseService);
  // Cache en memoria de las FeatureCollections por id de capa.
  private readonly cache = new Map<number, any>();

  readonly capas = signal<Capa[] | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    void this.loadCapas();
  }

  async loadCapas(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const data = await this.supabase.getTableData('capas_inventario', {
        categoria: 'CATASTRO',
      });
      this.capas.set(
        (data ?? []).map((row: any) => ({
          id: row.id as number,
          name: row.capa as string,
          category: row.categoria as string,
        })),
      );
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Error al cargar capas');
    } finally {
      this.loading.set(false);
    }
  }

  getCapa(id: number): Capa | undefined {
    return this.capas()?.find((capa) => capa.id === id);
  }

  getCapaByName(name: string): Capa | undefined {
    return this.capas()?.find((capa) => capa.name === name);
  }

  getCollection(capaId: number): Promise<CatastroFeatureCollection> {
    const cached = this.cache.get(capaId);
    if (cached) {
      return cached as Promise<CatastroFeatureCollection>;
    }

    const promise = this.supabase
      .rpc('obtener_capa_geojson', { p_capa_id: capaId })
      .then((data) => {
        const collection = data as CatastroFeatureCollection;
        // Cachear la promesa para no volver a pedirla si se desactiva y reactiva la capa.
        this.cache.set(capaId, promise);
        return collection;
      });

    this.cache.set(capaId, promise);
    return promise;
  }
}
