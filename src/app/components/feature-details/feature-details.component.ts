import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { categoryColor } from '../../data/catastro-colors';
import type {
  CatastroFeature,
  Propietario,
  SelectedCatastroFeature,
  Vivienda,
  ViviendaRelacionada,
} from '../../data/catastro.types';
import { featureCenter, plainText } from '../../data/catastro-geometry';
import { SupabaseService } from '../../services/supabase';
import { CatastroDataService } from '../../services/catastro-data.service';

interface Propiedad {
  readonly key: string;
  readonly value: string;
}

interface NuevaAmbienteDraft {
  nombre_ambiente: string;
  nivel_piso: number;
  es_construido: boolean;
  largo: number;
  ancho: number;
  area_manual: number | null;
}

interface NuevaViviendaDraft {
  direccion: string;
  tipo_propiedad: string;
  metros_terreno: number;
  valor_m2_terreno: number;
  valor_m2_construido: number;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'string') {
    return value.length > 0 ? value : '—';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

@Component({
  selector: 'app-feature-details',
  imports: [DecimalPipe],
  templateUrl: './feature-details.component.html',
  styleUrl: './feature-details.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeatureDetailsComponent {
  private readonly dataService = inject(CatastroDataService);
  private readonly supabase = inject(SupabaseService);

  readonly selected = this.dataService.selectedFeature;

  readonly propiedades = computed<readonly Propiedad[]>(() => {
    const selected = this.selected();
    if (!selected) {
      return [];
    }
    return Object.entries(selected.feature.properties).map(([key, value]) => ({
      key,
      value: formatValue(value),
    }));
  });

  readonly textoOriginal = computed(() => {
    const selected = this.selected();
    return selected ? String(selected.feature.properties['Text'] ?? '') : '';
  });

  readonly textoLimpio = computed(() => plainText(this.textoOriginal()));

  readonly centro = computed(() => {
    const selected = this.selected();
    return selected ? featureCenter(selected.feature) : null;
  });

  readonly esLocal = computed(() => {
    const selected = this.selected();
    return selected ? selected.feature.properties['_geo'] === false : false;
  });

  readonly esLocalEnCapaMixta = computed(() => {
    const selected = this.selected();
    return Boolean(selected && this.esLocal() && selected.layer.geoCount > 0);
  });

  readonly geometryJson = computed(() => {
    const selected = this.selected();
    return selected ? JSON.stringify(selected.feature.geometry, null, 2) : '';
  });

  readonly entityJson = computed(() => {
    const selected = this.selected();
    return selected ? JSON.stringify(selected.feature, null, 2) : '';
  });

  // Relación vivienda + propietario + ambientes para la entidad seleccionada.
  readonly relacion = signal<ViviendaRelacionada | null>(null);
  readonly loadingRelacion = signal(false);
  readonly errorRelacion = signal<string | null>(null);
  readonly elementoId = computed<number | null>(() => {
    const selected = this.selected();
    return selected ? this.getElementoId(selected.feature) : null;
  });

  // Formularios editables (se inicializan desde la relación cargada).
  readonly formVivienda = signal<Vivienda | null>(null);
  readonly formPropietario = signal<Propietario | null>(null);
  readonly nuevaAmbiente = signal<NuevaAmbienteDraft>({
    nombre_ambiente: '',
    nivel_piso: 0,
    es_construido: false,
    largo: 0,
    ancho: 0,
    area_manual: null,
  });
  readonly nuevaVivienda = signal<NuevaViviendaDraft>({
    direccion: '',
    tipo_propiedad: '',
    metros_terreno: 0,
    valor_m2_terreno: 0,
    valor_m2_construido: 0,
  });

  constructor() {
    effect(() => {
      const selected = this.selected();
      if (selected) {
        void this.cargarRelacion(selected);
      }
    });
  }

  private async cargarRelacion(selected: SelectedCatastroFeature): Promise<void> {
    const elementoId = this.getElementoId(selected.feature);
    if (elementoId === null) {
      return;
    }
    this.loadingRelacion.set(true);
    this.errorRelacion.set(null);
    try {
      const rel = await this.supabase.getViviendaByElementoId(elementoId);
      this.relacion.set(rel);
      this.formVivienda.set(rel ? { ...rel } : null);
      this.formPropietario.set(rel?.propietarios ? { ...rel.propietarios } : null);
    } catch (e) {
      this.errorRelacion.set(e instanceof Error ? e.message : 'Error al cargar la relación.');
    } finally {
      this.loadingRelacion.set(false);
    }
  }

  private getElementoId(feature: CatastroFeature): number | null {
    const id = feature.id ?? feature.properties['_id'] ?? feature.properties['EntityHandle'];
    if (id === null || id === undefined || id === '') {
      return null;
    }
    const num = Number(id);
    return Number.isFinite(num) ? num : null;
  }

  private async refreshRelacion(): Promise<void> {
    const selected = this.selected();
    if (!selected) {
      return;
    }
    await this.cargarRelacion(selected);
  }

  private actualizarVivienda(patch: Partial<Vivienda>): void {
    const current = this.formVivienda();
    if (!current) {
      return;
    }
    this.formVivienda.set({ ...current, ...patch });
  }

  private actualizarPropietario(patch: Partial<Propietario>): void {
    const current = this.formPropietario();
    if (!current) {
      return;
    }
    this.formPropietario.set({ ...current, ...patch });
  }

  private actualizarNuevaAmbiente(patch: Partial<NuevaAmbienteDraft>): void {
    this.nuevaAmbiente.update((draft) => ({ ...draft, ...patch }));
  }

  private actualizarNuevaVivienda(patch: Partial<NuevaViviendaDraft>): void {
    this.nuevaVivienda.update((draft) => ({ ...draft, ...patch }));
  }

  async guardarPropietario(): Promise<void> {
    const propietario = this.formPropietario();
    if (!propietario) {
      return;
    }
    await this.supabase.update(
      'propietarios',
      propietario.id_propietario,
      propietario as unknown as Record<string, unknown>,
    );
    await this.refreshRelacion();
  }

  async guardarVivienda(): Promise<void> {
    const vivienda = this.formVivienda();
    if (!vivienda) {
      return;
    }
    await this.supabase.update(
      'viviendas',
      vivienda.id_vivienda,
      vivienda as unknown as Record<string, unknown>,
    );
    await this.refreshRelacion();
  }

  async agregarAmbiente(): Promise<void> {
    const vivienda = this.formVivienda() ?? this.relacion();
    const draft = this.nuevaAmbiente();
    if (!vivienda || !draft.nombre_ambiente) {
      return;
    }
    const row = {
      id_vivienda: vivienda.id_vivienda,
      nombre_ambiente: draft.nombre_ambiente,
      nivel_piso: draft.nivel_piso,
      es_construido: draft.es_construido,
      largo: draft.largo,
      ancho: draft.ancho,
      area_manual: draft.area_manual,
      metros_cuadrados: draft.area_manual ?? draft.largo * draft.ancho,
    };
    await this.supabase.insert('ambientes', row);
    this.nuevaAmbiente.set({
      nombre_ambiente: '',
      nivel_piso: 0,
      es_construido: false,
      largo: 0,
      ancho: 0,
      area_manual: null,
    });
    await this.refreshRelacion();
  }

  async eliminarAmbiente(id: number): Promise<void> {
    await this.supabase.remove('ambientes', id);
    await this.refreshRelacion();
  }

  async registrarVivienda(): Promise<void> {
    const draft = this.nuevaVivienda();
    const elementoId = this.elementoId();
    if (elementoId === null || !draft.direccion || !draft.tipo_propiedad) {
      return;
    }
    const row = {
      id_propietario: null,
      elemento_id: elementoId,
      direccion: draft.direccion,
      tipo_propiedad: draft.tipo_propiedad,
      metros_terreno: draft.metros_terreno,
      valor_m2_terreno: draft.valor_m2_terreno,
      valor_m2_construido: draft.valor_m2_construido,
    };
    await this.supabase.insert('viviendas', row);
    await this.refreshRelacion();
  }

  colorFor(categoria: string): string {
    return categoryColor(categoria);
  }

  cerrar(): void {
    this.dataService.clearSelection();
  }

  descargarFichaPdf(): void {
    const rel = this.relacion();
    const selected = this.selected();
    if (!rel || !selected) {
      return;
    }

    import('jspdf').then(({ jsPDF }) => {
      import('jspdf-autotable').then((autotableModule) => {
        const autoTable = autotableModule.default;
        const doc = new jsPDF();

        // Helper: dibuja una tabla y devuelve la posición Y siguiente.
        const drawTable = (
          head: (string | number)[][],
          body: (string | number)[][],
          startY: number,
        ): number => {
          autoTable(doc, { head, body, startY });
          const last = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
          return last?.finalY ?? startY + 10;
        };

        doc.setFontSize(16);
        doc.text('Ficha Catastral — Gobierno Autónomo Municipal de Pocoata', 14, 20, {
          align: 'center',
        });

        // Propietario
        doc.setFontSize(12);
        doc.text('Propietario', 14, 35);
        let y = drawTable(
          [['Campo', 'Valor']],
          [
            ['Nombre completo', rel.propietarios?.nombre_completo ?? '—'],
            ['Documento', rel.propietarios?.documento_identidad ?? '—'],
            ['Teléfono', rel.propietarios?.telefono ?? '—'],
            ['Email', rel.propietarios?.email ?? '—'],
          ],
          42,
        );
        y += 5;

        // Vivienda y Avalúo
        doc.setFontSize(12);
        doc.text('Vivienda y Avalúo', 14, y);
        const totalEstimado =
          rel.metros_terreno * rel.valor_m2_terreno + rel.valor_m2_construido;
        y = drawTable(
          [['Dato', 'Valor']],
          [
            ['Dirección', rel.direccion],
            ['Tipo propiedad', rel.tipo_propiedad],
            ['Metros terreno', String(rel.metros_terreno)],
            ['Valor m² terreno', String(rel.valor_m2_terreno)],
            ['Valor m² construido', String(rel.valor_m2_construido)],
            ['Total estimado', totalEstimado.toFixed(2)],
          ],
          y,
        );
        y += 5;

        // Ambientes
        doc.setFontSize(12);
        doc.text('Ambientes', 14, y);
        y = drawTable(
          [['Nombre', 'Nivel piso', '¿Construido?', 'Dimensiones', 'm²']],
          rel.ambientes.map((ambiente) => [
            ambiente.nombre_ambiente,
            String(ambiente.nivel_piso),
            ambiente.es_construido ? 'Sí' : 'No',
            `${ambiente.largo} × ${ambiente.ancho}`,
            String(ambiente.metros_cuadrados),
          ]),
          y,
        );
        y += 5;

        // Croquis vectorial del polígono seleccionado
        const svg = this.construirSvgCroquis(selected.feature);
        if (svg) {
          doc.addSvgAsImage(svg, 14, y, 180, 100, 'croquis');
        }

        // Datos técnicos del CAD
        const handle =
          selected.feature.properties['EntityHandle'] ?? selected.feature.properties['_id'] ?? '—';
        const centroWgs84 = featureCenter(selected.feature);
        doc.setFontSize(10);
        doc.text('Datos técnicos del CAD', 14, y + 115);
        doc.text(`EntityHandle: ${handle}`, 14, y + 120);
        if (centroWgs84) {
          doc.text(`Centro WGS84: ${centroWgs84[0]}, ${centroWgs84[1]}`, 14, y + 125);
        }

        doc.save('Ficha Catastral Pocoata.pdf');
      });
    }).catch(() => undefined);
  }

  private construirSvgCroquis(feature: CatastroFeature): string | null {
    const geom = feature.geometry;
    if (!geom || geom.type !== 'Polygon' || !geom.coordinates) {
      return null;
    }
    const coords = geom.coordinates as unknown as number[][][];
    const ring = coords[0];
    if (!Array.isArray(ring) || ring.length < 4) {
      return null;
    }
    const points = ring.map((coord) => coord.join(',')).join(' ');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="100"><polygon points="${points}" fill="rgba(37,99,235,0.3)" stroke="#2563eb" stroke-width="1" /></svg>`;
  }
}
