import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { BandejaTramitesComponent } from '../bandeja-tramites/bandeja-tramites.component';
import { categoryColor } from '../../data/catastro-colors';
import type { Capa } from '../../services/capa.service';
import { CapaService } from '../../services/capa.service';
import { MapLayerService } from '../../services/map-layer.service';

interface CapaGrupo {
  readonly categoria: string;
  readonly capas: readonly Capa[];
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
  imports: [BandejaTramitesComponent],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  private readonly capaService = inject(CapaService);
  readonly mapLayerService = inject(MapLayerService);

  readonly capas = this.capaService.capas;
  readonly loading = this.capaService.loading;
  readonly error = this.capaService.error;

  readonly totalVisible = computed(() => this.mapLayerService.visibleLayerIds().size);

  readonly pestana = signal<'capas' | 'tramites'>('capas');
  private readonly bandeja = viewChild(BandejaTramitesComponent);
  readonly expedientesActivos = computed(() => this.bandeja()?.activos() ?? 0);

  readonly grupos = computed<readonly CapaGrupo[]>(() => {
    const capas = this.capas();
    if (!capas) {
      return [];
    }

    const query = normalizar(this.query().trim());
    const filtered = capas.filter((capa) => {
      if (!query) {
        return true;
      }
      return normalizar(capa.name).includes(query) || normalizar(capa.category).includes(query);
    });

    const grouped = new Map<string, Capa[]>();
    for (const capa of filtered) {
      const grupo = grouped.get(capa.category) ?? [];
      grupo.push(capa);
      grouped.set(capa.category, grupo);
    }

    return [...grouped.entries()]
      .map(([categoria, capas]) => ({
        categoria,
        capas: [...capas].sort((a, b) => a.id - b.id),
      }))
      .sort((a, b) => {
        const indexA = CATEGORY_ORDER.indexOf(a.categoria);
        const indexB = CATEGORY_ORDER.indexOf(b.categoria);
        const orderA = indexA === -1 ? CATEGORY_ORDER.length : indexA;
        const orderB = indexB === -1 ? CATEGORY_ORDER.length : indexB;
        return orderA - orderB || a.categoria.localeCompare(b.categoria, 'es');
      });
  });

  readonly query = signal('');

  readonly collapsed = signal<ReadonlySet<string>>(
    new Set<string>(CATEGORY_ORDER.filter((categoria) => categoria !== 'Catastro')),
  );

  colorFor(categoria: string): string {
    return categoryColor(categoria);
  }

  isVisible(layerId: number): boolean {
    return this.mapLayerService.isVisible(layerId);
  }

  toggle(layerId: number): void {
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

  seleccionarPestana(pestana: 'capas' | 'tramites'): void {
    this.pestana.set(pestana);
    if (pestana === 'tramites') {
      this.bandeja()?.recargar();
    }
  }

  activateCatastro(): void {
    const next = new Set<number>();
    for (const capa of this.capas() ?? []) {
      if (capa.category === 'Catastro') {
        next.add(capa.id);
      }
    }
    this.mapLayerService.setLayers(next);
  }

  clearLayers(): void {
    this.mapLayerService.clear();
  }
}
