import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { TramitesPredioComponent } from './tramites-predio.component';
import { area } from '@turf/area';
import { lineToPolygon } from '@turf/line-to-polygon';
import type {
  CatastroFeature,
  Propietario,
  SelectedCatastroFeature,
  TramitePredio,
  ViviendaRelacionada,
} from '../../data/catastro.types';
import { featureCenter } from '../../data/catastro-geometry';
import { SupabaseService } from '../../services/supabase';
import { CatastroDataService } from '../../services/catastro-data.service';
import { FichaCatastralPdfService } from '../../services/ficha-catastral-pdf.service';

interface NuevaAmbienteDraft {
  nombre_ambiente: string;
  nivel_piso: number;
  es_construido: boolean;
  largo: number;
  ancho: number;
  area_manual: number | null;
}

interface PropietarioForm {
  id_propietario?: number;
  nombre_completo: string;
  documento_identidad: string;
  telefono: string;
  email: string;
}

type SeccionFormulario = 'propietario' | 'predio' | 'colindancias' | 'ambientes';

const SECCIONES_POR_DEFECTO: Record<SeccionFormulario, boolean> = {
  propietario: true,
  predio: true,
  colindancias: false,
  ambientes: false,
};

interface ViviendaForm {
  id_vivienda?: number;
  direccion: string;
  tipo_propiedad: string;
  metros_terreno: number;
  valor_m2_terreno: number;
  valor_m2_construido: number;
  // Campos del Certificado de Registro y Avalúo Catastral.
  numero_certificado: string;
  codigo_catastral: string;
  matricula_propiedad: string;
  numero_testimonio: string;
  superficie_testimonio: number | null;
  patron_asentamiento: string;
  colindancia_norte: string;
  colindancia_sur: string;
  colindancia_este: string;
  colindancia_oeste: string;
}

const TIPOS_PROPIPIEDAD = [
  'Vivienda Unifamiliar',
  'Comercio',
  'Mixto',
  'Lote Baldío',
  'Equipamiento',
] as const;

const VALORES_POR_TIPO: Record<string, { terreno: number; construido: number }> = {
  'Vivienda Unifamiliar': { terreno: 150, construido: 1200 },
  Comercio: { terreno: 250, construido: 1500 },
  Mixto: { terreno: 200, construido: 1000 },
  'Lote Baldío': { terreno: 0, construido: 0 },
  Equipamiento: { terreno: 300, construido: 2000 },
};

/** Genera el N° de certificado con formato `N° 0001/AAAA` (editable en el formulario). */
function generarNumeroCertificado(base?: number): string {
  const year = new Date().getFullYear();
  const numero = base !== undefined && Number.isFinite(base) && base > 0 ? Math.trunc(base) : 1;
  return `N° ${String(numero).padStart(4, '0')}/${year}`;
}

@Component({
  selector: 'app-feature-details',
  imports: [DecimalPipe, TramitesPredioComponent],
  templateUrl: './feature-details.component.html',
  styleUrl: './feature-details.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeatureDetailsComponent {
  private readonly dataService = inject(CatastroDataService);
  private readonly supabase = inject(SupabaseService);
  private readonly fichaPdfService = inject(FichaCatastralPdfService);

  readonly selected = this.dataService.selectedFeature;
  readonly pestanaActiva = signal<'ficha' | 'tramites'>('ficha');
  private ultimaSolicitudTramites = 0;

  // Historial de trámites del predio seleccionado ( compartido con la pestaña ).
  readonly tramites = signal<readonly TramitePredio[]>([]);
  readonly tramitesCount = computed(() => this.tramites().length);
  readonly loadingTramites = signal(false);
  readonly errorTramites = signal<string | null>(null);

  // Coordenadas WGS84 del predio: se mantienen en memoria para el PDF,
  // pero ya no se muestran en el panel.
  readonly centro = computed(() => {
    const selected = this.selected();
    return selected ? featureCenter(selected.feature) : null;
  });

  // Superficie calculada del terreno (m²) desde la geometría del predio:
  // se mantiene en memoria para el formulario (relevamiento) y el PDF,
  // pero ya no se muestra en el panel.
  readonly superficieCalculada = computed<number | null>(() => {
    const selected = this.selected();
    return selected ? this.getPolygonArea(selected.feature) : null;
  });

  readonly esLoteBaldio = computed(
    () => this.formVivienda().tipo_propiedad === 'Lote Baldío',
  );

  readonly ambientesConstruidos = computed(() =>
    (this.relacion()?.ambientes ?? []).filter((ambiente) => ambiente.es_construido),
  );

  // Superficie (m²) del ambiente en edición: largo × ancho, al instante.
  readonly areaNuevaAmbiente = computed(() => {
    const draft = this.nuevaAmbiente();
    const largo = Number.isFinite(draft.largo) ? draft.largo : 0;
    const ancho = Number.isFinite(draft.ancho) ? draft.ancho : 0;
    return largo * ancho;
  });

  // Resumen en vivo del formulario de vivienda: total del terreno y avalúo total.
  // Avalúo total = (metros_terreno * valor_m2_terreno) + (total m² construidos * valor_m2_construido).
  // En Lote Baldío no se suma ambiente alguno y el valor construido es 0.
  readonly resumenVivienda = computed(() => {
    const vivienda = this.formVivienda();
    const totalTerreno =
      (vivienda?.metros_terreno ?? 0) * (vivienda?.valor_m2_terreno ?? 0);
    const totalM2Construidos = (this.relacion()?.ambientes ?? []).reduce(
      (sum, ambiente) => sum + (ambiente.es_construido ? ambiente.metros_cuadrados : 0),
      0,
    );
    const draft = this.nuevaAmbiente();
    const areaDraft =
      !this.esLoteBaldio() && draft.es_construido ? this.areaNuevaAmbiente() : 0;
    const avaluoTotal =
      totalTerreno +
      (totalM2Construidos + areaDraft) * (vivienda?.valor_m2_construido ?? 0);
    return { totalTerreno, avaluoTotal };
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
  readonly formPropietario = signal<PropietarioForm>({
    nombre_completo: '',
    documento_identidad: '',
    telefono: '',
    email: '',
  });
  readonly formVivienda = signal<ViviendaForm>({
    direccion: '',
    tipo_propiedad: TIPOS_PROPIPIEDAD[0],
    metros_terreno: 0,
    valor_m2_terreno: 0,
    valor_m2_construido: 0,
    numero_certificado: generarNumeroCertificado(),
    codigo_catastral: '',
    matricula_propiedad: '',
    numero_testimonio: '',
    superficie_testimonio: null,
    patron_asentamiento: '',
    colindancia_norte: '',
    colindancia_sur: '',
    colindancia_este: '',
    colindancia_oeste: '',
  });
  readonly nuevaAmbiente = signal<NuevaAmbienteDraft>({
    nombre_ambiente: '',
    nivel_piso: 0,
    // La sección 4 es de ambientes *construidos*: las filas nuevas lo son.
    es_construido: true,
    largo: 0,
    ancho: 0,
    area_manual: null,
  });

  // Estado del acordeón de la Ficha Catastral (secciones expandibles).
  readonly seccionesAbiertas = signal<Record<SeccionFormulario, boolean>>({
    ...SECCIONES_POR_DEFECTO,
  });

  seccionAbierta(seccion: SeccionFormulario): boolean {
    return this.seccionesAbiertas()[seccion];
  }

  alternarSeccion(seccion: SeccionFormulario): void {
    this.seccionesAbiertas.update((actual) => ({
      ...actual,
      [seccion]: !actual[seccion],
    }));
  }

  // Lista de propietarios existentes (para el selector).
  readonly propietarios = signal<Propietario[]>([]);
  readonly tiposPropiedad: readonly string[] = TIPOS_PROPIPIEDAD;

  constructor() {
    effect(() => {
      const selected = this.selected();
      const solicitudTramites = this.dataService.tramitesTabRequest();
      if (selected) {
        // Al cambiar de predio, el acordeón vuelve a su estado por defecto.
        this.seccionesAbiertas.set({ ...SECCIONES_POR_DEFECTO });
        // La bandeja pide abrir directamente la pestaña de trámites; un clic
        // normal en el mapa sigue abriendo la ficha catastral.
        if (solicitudTramites !== this.ultimaSolicitudTramites) {
          this.ultimaSolicitudTramites = solicitudTramites;
          this.pestanaActiva.set('tramites');
        } else {
          this.pestanaActiva.set('ficha');
        }
        void this.cargarRelacion(selected);
      }

      const elementoId = this.elementoId();
      if (elementoId !== null) {
        void this.cargarTramites(elementoId);
      } else {
        this.tramites.set([]);
      }
    });
    void this.cargarPropietarios();
  }

  private async cargarTramites(elementoId: number): Promise<void> {
    this.loadingTramites.set(true);
    this.errorTramites.set(null);
    try {
      this.tramites.set(await this.supabase.getTramitesByElementoId(elementoId));
    } catch (e) {
      this.tramites.set([]);
      this.errorTramites.set(
        e instanceof Error ? e.message : 'No se pudieron cargar los trámites.',
      );
    } finally {
      this.loadingTramites.set(false);
    }
  }

  recargarTramites(): void {
    const elementoId = this.elementoId();
    if (elementoId !== null) {
      void this.cargarTramites(elementoId);
    }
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
      if (rel?.propietarios) {
        const pro = rel.propietarios;
        this.formPropietario.set({
          id_propietario: pro.id_propietario,
          nombre_completo: pro.nombre_completo,
          documento_identidad: pro.documento_identidad,
          telefono: pro.telefono,
          email: pro.email,
        });
      } else {
        this.formPropietario.set({
          nombre_completo: '',
          documento_identidad: '',
          telefono: '',
          email: '',
        });
      }
      if (rel) {
        this.formVivienda.set({
          id_vivienda: rel.id_vivienda,
          direccion: rel.direccion,
          tipo_propiedad: rel.tipo_propiedad,
          metros_terreno: rel.metros_terreno,
          valor_m2_terreno: rel.valor_m2_terreno,
          valor_m2_construido: rel.valor_m2_construido,
          numero_certificado:
            rel.numero_certificado?.trim() || generarNumeroCertificado(rel.id_vivienda),
          codigo_catastral: rel.codigo_catastral ?? '',
          matricula_propiedad: rel.matricula_propiedad ?? '',
          numero_testimonio: rel.numero_testimonio ?? '',
          superficie_testimonio: rel.superficie_testimonio ?? null,
          patron_asentamiento: rel.patron_asentamiento ?? '',
          colindancia_norte: rel.colindancia_norte ?? '',
          colindancia_sur: rel.colindancia_sur ?? '',
          colindancia_este: rel.colindancia_este ?? '',
          colindancia_oeste: rel.colindancia_oeste ?? '',
        });
      } else {
        // Vivienda aún no registrada: formulario limpio con N° de certificado generado.
        this.formVivienda.set({
          direccion: '',
          tipo_propiedad: TIPOS_PROPIPIEDAD[0],
          metros_terreno: 0,
          valor_m2_terreno: 0,
          valor_m2_construido: 0,
          numero_certificado: generarNumeroCertificado(),
          codigo_catastral: '',
          matricula_propiedad: '',
          numero_testimonio: '',
          superficie_testimonio: null,
          patron_asentamiento: '',
          colindancia_norte: '',
          colindancia_sur: '',
          colindancia_este: '',
          colindancia_oeste: '',
        });
      }
      this.sincronizarValoresVivienda();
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

  private getPolygonArea(feature: CatastroFeature): number | null {
    // 1. Usar el área calculada desde PostGIS si está disponible.
    const areaM2 = feature.properties['area_m2_calculada'];
    if (typeof areaM2 === 'number' && areaM2 > 0) {
      return areaM2;
    }

    const geom = feature.geometry;
    if (!geom) {
      return null;
    }

    // 2. LineString cerrado → convertir a Polygon con turf.lineToPolygon.
    if (geom.type === 'LineString') {
      const coords = geom.coordinates as unknown as number[][];
      if (coords.length >= 4 && this.esLineaCerrada(coords)) {
        try {
          const lineFeature = {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: coords },
          } as unknown as Parameters<typeof lineToPolygon>[0];
          const polygonFeature = lineToPolygon(lineFeature);
          const polygonGeom = polygonFeature.geometry;
          if (polygonGeom) {
            return area(polygonGeom as unknown as Parameters<typeof area>[0]);
          }
        } catch {
          return null;
        }
      }
      return null;
    }

    // Polygon directo.
    if (geom.type === 'Polygon') {
      try {
        return area(geom as unknown as Parameters<typeof area>[0]);
      } catch {
        return null;
      }
    }

    return null;
  }

  private esLineaCerrada(coords: number[][]): boolean {
    const first = coords[0];
    const last = coords[coords.length - 1];
    if (!first || !last || first.length < 2 || last.length < 2) {
      return false;
    }
    for (let i = 0; i < 2; i++) {
      if (Math.abs(first[i] - last[i]) > 1e-9) {
        return false;
      }
    }
    return true;
  }

  /**
   * Si metros_terreno aún es 0 y hay una entidad seleccionada con geometría
   * (Polygon o LineString cerrado), asigna el área redondeada a 2 decimales.
   * Además, si los valores por defecto siguen en 0, se rellenan según el tipo_propiedad.
   */
  private sincronizarValoresVivienda(): void {
    // Lote Baldío: sin construcción, el valor m² construido queda en 0.
    if (
      this.formVivienda().tipo_propiedad === 'Lote Baldío' &&
      this.formVivienda().valor_m2_construido !== 0
    ) {
      this.formVivienda.update((draft) => ({ ...draft, valor_m2_construido: 0 }));
    }

    if (this.formVivienda().metros_terreno === 0) {
      const selected = this.selected();
      if (selected) {
        const areaValue = this.getPolygonArea(selected.feature);
        if (areaValue !== null) {
          this.formVivienda.update((draft) => ({
            ...draft,
            metros_terreno: Math.round(areaValue * 100) / 100,
          }));
        }
      }
    }

    if (
      this.formVivienda().valor_m2_terreno === 0 &&
      this.formVivienda().valor_m2_construido === 0
    ) {
      const defaults =
        VALORES_POR_TIPO[this.formVivienda().tipo_propiedad] ??
        VALORES_POR_TIPO['Vivienda Unifamiliar'];
      this.formVivienda.update((draft) => ({
        ...draft,
        valor_m2_terreno: defaults.terreno,
        valor_m2_construido: defaults.construido,
      }));
    }
  }

  private async refreshRelacion(): Promise<void> {
    const selected = this.selected();
    if (!selected) {
      return;
    }
    await this.cargarRelacion(selected);
  }

  private actualizarVivienda(patch: Partial<ViviendaForm>): void {
    this.formVivienda.update((draft) => ({ ...draft, ...patch }));
  }

  private actualizarPropietario(patch: Partial<PropietarioForm>): void {
    this.formPropietario.update((draft) => ({ ...draft, ...patch }));
  }

  private actualizarNuevaAmbiente(patch: Partial<NuevaAmbienteDraft>): void {
    this.nuevaAmbiente.update((draft) => ({ ...draft, ...patch }));
  }

  async guardarFicha(): Promise<void> {
    // 1. Guardar el propietario (insertar si es nuevo).
    const propietario = this.formPropietario();
    let propietarioGuardado: Propietario;
    if (propietario.id_propietario !== undefined) {
      await this.supabase.update(
        'propietarios',
        propietario.id_propietario,
        {
          nombre_completo: propietario.nombre_completo,
          documento_identidad: propietario.documento_identidad,
          telefono: propietario.telefono,
          email: propietario.email,
        },
        'id_propietario',
      );
      propietarioGuardado = {
        id_propietario: propietario.id_propietario,
        nombre_completo: propietario.nombre_completo,
        documento_identidad: propietario.documento_identidad,
        telefono: propietario.telefono,
        email: propietario.email,
      };
    } else {
      const row = {
        nombre_completo: propietario.nombre_completo,
        documento_identidad: propietario.documento_identidad,
        telefono: propietario.telefono,
        email: propietario.email,
      };
      const result = await this.supabase.insert('propietarios', row);
      const inserted = Array.isArray(result) ? result[0] : result;
      if (!inserted || typeof inserted !== 'object') {
        return;
      }
      propietarioGuardado = inserted as Propietario;
    }

    // 2. Guardar (o insertar) la vivienda vinculada al propietario y al elemento.
    const vivienda = this.formVivienda();
    const textoONull = (value: string): string | null => {
      const limpio = value.trim();
      return limpio.length > 0 ? limpio : null;
    };
    const payloadBase = {
      direccion: vivienda.direccion,
      tipo_propiedad: vivienda.tipo_propiedad,
      metros_terreno: vivienda.metros_terreno,
      valor_m2_terreno: vivienda.valor_m2_terreno,
      // Lote Baldío: sin ambientes construidos, el valor queda en 0.
      valor_m2_construido:
        vivienda.tipo_propiedad === 'Lote Baldío' ? 0 : vivienda.valor_m2_construido,
      // Campos del Certificado de Registro y Avalúo Catastral.
      numero_certificado:
        textoONull(vivienda.numero_certificado) ?? generarNumeroCertificado(vivienda.id_vivienda),
      codigo_catastral: textoONull(vivienda.codigo_catastral),
      matricula_propiedad: textoONull(vivienda.matricula_propiedad),
      numero_testimonio: textoONull(vivienda.numero_testimonio),
      superficie_testimonio: vivienda.superficie_testimonio,
      patron_asentamiento: textoONull(vivienda.patron_asentamiento),
      colindancia_norte: textoONull(vivienda.colindancia_norte),
      colindancia_sur: textoONull(vivienda.colindancia_sur),
      colindancia_este: textoONull(vivienda.colindancia_este),
      colindancia_oeste: textoONull(vivienda.colindancia_oeste),
      id_propietario: propietarioGuardado.id_propietario,
    };
    if (vivienda.id_vivienda !== undefined) {
      await this.supabase.update('viviendas', vivienda.id_vivienda, payloadBase, 'id_vivienda');
    } else {
      const elementoId = this.elementoId();
      if (elementoId === null) {
        return;
      }
      const row = {
        ...payloadBase,
        elemento_id: elementoId,
      };
      await this.supabase.insert('viviendas', row);
    }
    await this.refreshRelacion();
  }

  async agregarAmbiente(): Promise<void> {
    const vivienda = this.formVivienda();
    const draft = this.nuevaAmbiente();
    if (!vivienda.id_vivienda || !draft.nombre_ambiente || this.esLoteBaldio()) {
      return;
    }
    const row = {
      id_vivienda: vivienda.id_vivienda,
      nombre_ambiente: draft.nombre_ambiente,
      nivel_piso: draft.nivel_piso,
      es_construido: true,
      largo: draft.largo,
      ancho: draft.ancho,
      area_manual: null,
      metros_cuadrados: draft.largo * draft.ancho,
    };
    await this.supabase.insert('ambientes', row);
    this.nuevaAmbiente.set({
      nombre_ambiente: '',
      nivel_piso: 0,
      es_construido: true,
      largo: 0,
      ancho: 0,
      area_manual: null,
    });
    await this.refreshRelacion();
  }

  async eliminarAmbiente(id: number): Promise<void> {
    await this.supabase.remove('ambientes', id, 'id_ambiente');
    await this.refreshRelacion();
  }

  onPropietarioSelect(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === '') {
      return;
    }
    const id = Number(value);
    const propietario = this.propietarios().find((p) => p.id_propietario === id);
    if (propietario) {
      this.formPropietario.set({
        id_propietario: propietario.id_propietario,
        nombre_completo: propietario.nombre_completo,
        documento_identidad: propietario.documento_identidad,
        telefono: propietario.telefono,
        email: propietario.email,
      });
    }
  }

  onTipoPropiedadSelect(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    // Lote Baldío: oculta Valor m² Construido y Ambientes, dejándolo en 0.
    this.actualizarVivienda({
      tipo_propiedad: value,
      ...(value === 'Lote Baldío' ? { valor_m2_construido: 0 } : {}),
    });
    this.sincronizarValoresVivienda();
  }

  private async cargarPropietarios(): Promise<void> {
    try {
      const rows = await this.supabase.getTableData('propietarios');
      this.propietarios.set((rows ?? []) as Propietario[]);
    } catch {
      // noop: la lista es opcional para seleccionar un propietario existente
    }
  }

  cerrar(): void {
    this.dataService.clearSelection();
  }

  seleccionarPestana(pestana: 'ficha' | 'tramites'): void {
    this.pestanaActiva.set(pestana);
  }

  descargarFichaPdf(): void {
    const rel = this.relacion();
    const selected = this.selected();
    if (!rel || !selected) {
      return;
    }

    // Se genera el certificado con los valores actuales del formulario
    // (incluye los campos del Certificado aunque aún no se hayan guardado).
    const viviendaForm = this.formVivienda();
    const propietarioForm = this.formPropietario();
    const vivienda: ViviendaRelacionada = {
      ...rel,
      direccion: viviendaForm.direccion,
      tipo_propiedad: viviendaForm.tipo_propiedad,
      metros_terreno: viviendaForm.metros_terreno,
      valor_m2_terreno: viviendaForm.valor_m2_terreno,
      valor_m2_construido:
        viviendaForm.tipo_propiedad === 'Lote Baldío' ? 0 : viviendaForm.valor_m2_construido,
      numero_certificado:
        viviendaForm.numero_certificado.trim() ||
        rel.numero_certificado ||
        generarNumeroCertificado(rel.id_vivienda),
      codigo_catastral: viviendaForm.codigo_catastral || rel.codigo_catastral,
      matricula_propiedad: viviendaForm.matricula_propiedad || rel.matricula_propiedad,
      numero_testimonio: viviendaForm.numero_testimonio || rel.numero_testimonio,
      superficie_testimonio:
        viviendaForm.superficie_testimonio ?? rel.superficie_testimonio,
      patron_asentamiento: viviendaForm.patron_asentamiento || rel.patron_asentamiento,
      colindancia_norte: viviendaForm.colindancia_norte || rel.colindancia_norte,
      colindancia_sur: viviendaForm.colindancia_sur || rel.colindancia_sur,
      colindancia_este: viviendaForm.colindancia_este || rel.colindancia_este,
      colindancia_oeste: viviendaForm.colindancia_oeste || rel.colindancia_oeste,
    };
    const propietario: Propietario | null =
      propietarioForm.id_propietario !== undefined ||
      propietarioForm.nombre_completo.trim().length > 0
        ? {
            id_propietario:
              propietarioForm.id_propietario ?? rel.propietarios?.id_propietario ?? 0,
            nombre_completo: propietarioForm.nombre_completo,
            documento_identidad: propietarioForm.documento_identidad,
            telefono: propietarioForm.telefono,
            email: propietarioForm.email,
          }
        : rel.propietarios;

    void this.fichaPdfService
      .generar({
        vivienda,
        propietario,
        ambientes: rel.ambientes,
        feature: selected.feature,
        centroWgs84: this.centro(),
        fechaEmision: new Date(),
      })
      .catch(() => undefined);
  }
}
