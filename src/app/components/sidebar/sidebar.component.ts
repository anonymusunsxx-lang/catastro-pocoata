import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { categoryColor } from '../../data/catastro-colors';
import type { CatastroLayer } from '../../data/catastro.types';
import { CatastroDataService } from '../../services/catastro-data.service';
import { MapLayerService } from '../../services/map-layer.service';

interface CapaGrupo {
  readonly categoria: string;
  readonly capas: readonly CatastroLayer[];
}

const CATEGORY_ORDER = [
  'Catastro',
  'Vías y movilidad',
  'Servicios',
  'Topografía',
  'Textos y anotaciones',
  'Cartografía',
  'Arquitectura',
  'Auxiliares',
  'Sin capa',
  'Otras capas',
];

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  private readonly dataService = inject(CatastroDataService);
  readonly mapLayerService = inject(MapLayerService);

  readonly manifest = this.dataService.manifest;
  readonly loading = this.dataService.loadingManifest;
  readonly error = this.dataService.manifestError;

  readonly query = signal('');
  readonly collapsed = signal<ReadonlySet<string>>(new Set<string>());

  readonly totalVisible = computed(() => this.mapLayerService.visibleLayerIds().size);

  readonly grupos = computed<readonly CapaGrupo[]>(() => {
    const manifest = this.manifest();
    if (!manifest) {
      return [];
    }

    const query = normalizar(this.query().trim());
    const filtered = manifest.layers.filter((layer) => {
      if (!query) {
        return true;
      }
      return (
        normalizar(layer.name).includes(query) ||
        normalizar(layer.category).includes(query) ||
        normalizar(layer.label).includes(query)
      );
    });

    const grouped = new Map<string, CatastroLayer[]>();
    for (const layer of filtered) {
      const grupo = grouped.get(layer.category) ?? [];
      grupo.push(layer);
      grouped.set(layer.category, grupo);
    }

    return [...grouped.entries()]
      .map(([categoria, capas]) => ({
        categoria,
        capas: [...capas].sort((a, b) => b.count - a.count),
      }))
      .sort((a, b) => {
        const indexA = CATEGORY_ORDER.indexOf(a.categoria);
        const indexB = CATEGORY_ORDER.indexOf(b.categoria);
        const orderA = indexA === -1 ? CATEGORY_ORDER.length : indexA;
        const orderB = indexB === -1 ? CATEGORY_ORDER.length : indexB;
        return orderA - orderB || a.categoria.localeCompare(b.categoria, 'es');
      });
  });

  constructor() {
    void this.dataService.ensureManifest().catch(() => undefined);
  }

  colorFor(categoria: string): string {
    return categoryColor(categoria);
  }

  isVisible(layerId: string): boolean {
    return this.mapLayerService.isVisible(layerId);
  }

  toggle(layerId: string): void {
    this.mapLayerService.toggleLayer(layerId);
  }

  setQuery(event: Event): void {
    const target = event.target;
    this.query.set(target instanceof HTMLInputElement ? target.value : '');
  }

  isCollapsed(categoria: string): boolean {
    return this.query().trim().length === 0 && this.collapsed().has(categoria);
  }

  toggleGroup(categoria: string): void {
    const next = new Set(this.collapsed());
    if (next.has(categoria)) {
      next.delete(categoria);
    } else {
      next.add(categoria);
    }
    this.collapsed.set(next);
  }

  activateCatastro(): void {
    const manifest = this.manifest();
    if (!manifest) {
      return;
    }
    const next = new Set(this.mapLayerService.visibleLayerIds());
    for (const layer of manifest.layers) {
      if (layer.category === 'Catastro' && layer.geoCount > 0) {
        next.add(layer.id);
      }
    }
    this.mapLayerService.setLayers(next);
  }

  clearLayers(): void {
    this.mapLayerService.clear();
  }

  toggleLocal(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.mapLayerService.setIncludeLocal(target.checked);
    }
  }
}
