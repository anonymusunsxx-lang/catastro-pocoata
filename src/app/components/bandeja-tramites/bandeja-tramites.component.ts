import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { EstadoTramite, TramitePredio } from '../../data/catastro.types';
import { CatastroDataService } from '../../services/catastro-data.service';
import { ComprobanteTramitePdfService } from '../../services/comprobante-tramite-pdf.service';
import { SupabaseService } from '../../services/supabase';

type FiltroEstado = EstadoTramite | 'Todos';

const ESTADOS: readonly FiltroEstado[] = [
  'Todos',
  'Ingresado',
  'En revisión técnica',
  'Observado',
  'Listo para recoger',
];

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

@Component({
  selector: 'app-bandeja-tramites',
  templateUrl: './bandeja-tramites.component.html',
  styleUrl: './bandeja-tramites.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BandejaTramitesComponent {
  private readonly supabase = inject(SupabaseService);
  private readonly catastroData = inject(CatastroDataService);
  private readonly comprobantePdf = inject(ComprobanteTramitePdfService);

  readonly tramites = signal<readonly TramitePredio[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly busqueda = signal('');
  readonly filtroEstado = signal<FiltroEstado>('Todos');
  readonly generandoTicket = signal(false);
  readonly ubicandoId = signal<number | null>(null);
  readonly estados = ESTADOS;

  /** Expedientes pendientes: se excluyen los ya entregados. */
  readonly activos = computed(
    () => this.tramites().filter((tramite) => tramite.estado !== 'Listo para recoger').length,
  );

  readonly filtrados = computed(() => {
    const query = normalizar(this.busqueda().trim());
    const estado = this.filtroEstado();

    return this.tramites().filter((tramite) => {
      if (estado !== 'Todos' && tramite.estado !== estado) {
        return false;
      }
      if (!query) {
        return true;
      }
      const campos = [
        tramite.codigo_seguimiento,
        tramite.solicitante_nombre,
        tramite.solicitante_ci,
        tramite.tipos_tramite?.nombre,
      ].map((valor) => normalizar(valor ?? ''));
      return campos.some((campo) => campo.includes(query));
    });
  });

  constructor() {
    void this.recargar();
  }

  async recargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.tramites.set(await this.supabase.getTramitesGenerales());
    } catch (e) {
      this.error.set(
        e instanceof Error ? e.message : 'No se pudo cargar la bandeja de trámites.',
      );
    } finally {
      this.cargando.set(false);
    }
  }

  onBusqueda(event: Event): void {
    this.busqueda.set((event.target as HTMLInputElement).value);
  }

  onFiltroEstado(event: Event): void {
    this.filtroEstado.set((event.target as HTMLSelectElement).value as FiltroEstado);
  }

  /** Ubica el predio en el plano y abre su ficha en la pestaña de trámites. */
  async abrirEnMapa(tramite: TramitePredio): Promise<void> {
    if (this.ubicandoId() !== null) {
      return;
    }

    this.ubicandoId.set(tramite.id);
    this.error.set(null);
    try {
      const encontrado = await this.catastroData.selectByElementoId(tramite.elemento_id);
      if (!encontrado) {
        this.error.set('No se encontró el predio en el plano para este expediente.');
      }
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo ubicar el predio.');
    } finally {
      this.ubicandoId.set(null);
    }
  }

  async descargarTicket(event: Event, tramite: TramitePredio): Promise<void> {
    event.stopPropagation();
    if (this.generandoTicket()) {
      return;
    }

    this.generandoTicket.set(true);
    this.error.set(null);
    try {
      await this.comprobantePdf.generar({ tramite });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo generar el comprobante PDF.');
    } finally {
      this.generandoTicket.set(false);
    }
  }

  estadoClase(estado: string): string {
    switch (estado) {
      case 'Listo para recoger':
        return 'rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800';
      case 'Observado':
        return 'rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700';
      case 'En revisión técnica':
        return 'rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800';
      default:
        return 'rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700';
    }
  }

  formatoFecha(valor: string): string {
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) {
      return valor;
    }
    return fecha.toLocaleDateString('es-BO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  }
}
