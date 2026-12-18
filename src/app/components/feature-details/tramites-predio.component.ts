import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EstadoTramite, TipoTramite, TramitePredio } from '../../data/catastro.types';
import { requisitosComoLista } from '../../data/tramite-utils';
import { ComprobanteTramitePdfService } from '../../services/comprobante-tramite-pdf.service';
import { SupabaseService } from '../../services/supabase';

const ESTADOS: readonly EstadoTramite[] = [
  'Ingresado',
  'En revisión técnica',
  'Observado',
  'Listo para recoger',
];

@Component({
  selector: 'app-tramites-predio',
  imports: [FormsModule],
  templateUrl: './tramites-predio.component.html',
  styleUrl: './tramites-predio.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TramitesPredioComponent {
  private readonly supabase = inject(SupabaseService);
  private readonly comprobantePdf = inject(ComprobanteTramitePdfService);

  readonly elementoId = input<number | null>(null);
  readonly tramites = input<readonly TramitePredio[]>([]);
  readonly cargando = input(false);

  /** Notifica al panel que debe recargar el historial (y el contador de la pestaña). */
  readonly actualizado = output<void>();

  readonly tiposTramite = signal<TipoTramite[]>([]);
  readonly formAbierto = signal(false);
  readonly saving = signal(false);
  readonly guardandoId = signal<number | null>(null);
  readonly error = signal<string | null>(null);
  readonly ultimoTramite = signal<TramitePredio | null>(null);
  readonly generandoTicket = signal(false);

  readonly tipoSeleccionadoId = signal<number | null>(null);
  readonly solicitanteNombre = signal('');
  readonly solicitanteCi = signal('');
  readonly tecnicoAsignado = signal('');
  readonly observaciones = signal('');

  readonly estados = ESTADOS;
  readonly tipoSeleccionado = computed<TipoTramite | null>(() => {
    const id = this.tipoSeleccionadoId();
    return id === null
      ? null
      : (this.tiposTramite().find((tipo) => tipo.id === id) ?? null);
  });

  constructor() {
    void this.cargarTipos();
  }

  private async cargarTipos(): Promise<void> {
    try {
      this.tiposTramite.set(await this.supabase.getTiposTramite());
    } catch (e) {
      this.error.set(
        e instanceof Error ? e.message : 'No se pudieron cargar los tipos de trámite.',
      );
    }
  }

  alternarFormulario(): void {
    this.formAbierto.update((abierto) => !abierto);
    if (!this.formAbierto()) {
      this.error.set(null);
    }
  }

  onTipoChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.tipoSeleccionadoId.set(value ? Number(value) : null);
  }

  onCampoChange(campo: 'solicitante' | 'ci' | 'tecnico' | 'observaciones', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    switch (campo) {
      case 'solicitante':
        this.solicitanteNombre.set(value);
        break;
      case 'ci':
        this.solicitanteCi.set(value);
        break;
      case 'tecnico':
        this.tecnicoAsignado.set(value);
        break;
      case 'observaciones':
        this.observaciones.set(value);
        break;
    }
  }

  /** Los requisitos son jsonb: pueden llegar como arreglo, objeto o texto. */
  requisitosLista(tipo: TipoTramite): readonly string[] {
    return requisitosComoLista(tipo.requisitos);
  }

  async registrarTramite(): Promise<void> {
    const elementoId = this.elementoId();
    const tipo = this.tipoSeleccionado();
    if (elementoId === null || !tipo || this.saving()) {
      return;
    }

    const codigo = this.generarCodigoSeguimiento();
    const solicitanteNombre = this.solicitanteNombre().trim() || null;
    const solicitanteCi = this.solicitanteCi().trim() || null;
    const tecnicoAsignado = this.tecnicoAsignado().trim() || null;
    const observaciones = this.observaciones().trim() || null;
    const fechaIngreso = new Date().toISOString();

    this.saving.set(true);
    this.error.set(null);
    this.ultimoTramite.set(null);

    try {
      await this.supabase.crearTramitePredio({
        codigo_seguimiento: codigo,
        elemento_id: elementoId,
        tipo_tramite_id: tipo.id,
        solicitante_nombre: solicitanteNombre,
        solicitante_ci: solicitanteCi,
        estado: 'Ingresado',
        tecnico_asignado: tecnicoAsignado,
        observaciones: observaciones,
      });

      // Se conserva el registro local para poder descargar su ticket desde el
      // banner, aunque el historial todavía no haya terminado de recargarse.
      this.ultimoTramite.set({
        id: -1,
        codigo_seguimiento: codigo,
        elemento_id: elementoId,
        tipo_tramite_id: tipo.id,
        solicitante_nombre: solicitanteNombre,
        solicitante_ci: solicitanteCi,
        estado: 'Ingresado',
        tecnico_asignado: tecnicoAsignado,
        observaciones: observaciones,
        fecha_ingreso: fechaIngreso,
        fecha_actualizacion: null,
        tipos_tramite: tipo,
      });
      this.limpiarFormulario();
      this.actualizado.emit();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo registrar el trámite.');
    } finally {
      this.saving.set(false);
    }
  }

  /** Genera y descarga al instante el comprobante de ingreso en PDF. */
  async descargarTicket(tramite: TramitePredio): Promise<void> {
    if (this.generandoTicket()) {
      return;
    }

    this.generandoTicket.set(true);
    this.error.set(null);
    try {
      await this.comprobantePdf.generar({ tramite });
    } catch (e) {
      this.error.set(
        e instanceof Error ? e.message : 'No se pudo generar el comprobante PDF.',
      );
    } finally {
      this.generandoTicket.set(false);
    }
  }

  async cambiarEstado(tramite: TramitePredio, event: Event): Promise<void> {
    const estado = (event.target as HTMLSelectElement).value as EstadoTramite;
    if (!estado || estado === tramite.estado) {
      return;
    }

    this.guardandoId.set(tramite.id);
    this.error.set(null);
    try {
      await this.supabase.actualizarTramite(tramite.id, { estado });
      this.actualizado.emit();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo actualizar el estado.');
    } finally {
      this.guardandoId.set(null);
    }
  }

  async actualizarObservaciones(tramite: TramitePredio, event: Event): Promise<void> {
    const observaciones = (event.target as HTMLTextAreaElement).value.trim() || null;
    if (observaciones === (tramite.observaciones ?? null)) {
      return;
    }

    this.guardandoId.set(tramite.id);
    this.error.set(null);
    try {
      await this.supabase.actualizarTramite(tramite.id, { observaciones });
      this.actualizado.emit();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudieron guardar las observaciones.');
    } finally {
      this.guardandoId.set(null);
    }
  }

  estadoClase(estado: string): string {
    switch (estado) {
      case 'Ingresado':
        return 'rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700';
      case 'En revisión técnica':
        return 'rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800';
      case 'Observado':
        return 'rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700';
      case 'Listo para recoger':
        return 'rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800';
      default:
        return 'rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700';
    }
  }

  formatoFecha(value: string | null | undefined): string {
    if (!value) {
      return '-';
    }
    const fecha = new Date(value);
    if (Number.isNaN(fecha.getTime())) {
      return value;
    }
    return fecha.toLocaleString('es-BO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private generarCodigoSeguimiento(): string {
    const anio = new Date().getFullYear();
    const correlativo = Math.floor(Math.random() * 10000);
    return `TRM-${anio}-${String(correlativo).padStart(4, '0')}`;
  }

  private limpiarFormulario(): void {
    this.tipoSeleccionadoId.set(null);
    this.solicitanteNombre.set('');
    this.solicitanteCi.set('');
    this.tecnicoAsignado.set('');
    this.observaciones.set('');
  }
}
