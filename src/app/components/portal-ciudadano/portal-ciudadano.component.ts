import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { LatLngExpression, Map as LeafletMap } from 'leaflet';
import type { EstadoTramite, TipoTramite, TramitePredio } from '../../data/catastro.types';
import { requisitosComoLista } from '../../data/tramite-utils';
import { SupabaseService } from '../../services/supabase';

type EstadoBusqueda = 'inicial' | 'buscando' | 'encontrado' | 'no_encontrado' | 'error';

const PASOS_TRAMITE: readonly EstadoTramite[] = [
  'Ingresado',
  'En revisión técnica',
  'Observado',
  'Listo para recoger',
];

const CENTRO_POCOATA: readonly [number, number] = [-18.7019, -66.1589];

interface PuntoInteres {
  readonly nombre: string;
  readonly descripcion: string;
  readonly coords: readonly [number, number];
}

const PUNTOS_INTERES: readonly PuntoInteres[] = [
  {
    nombre: 'Plaza Principal',
    descripcion: 'Corazón cívico y punto de encuentro del municipio.',
    coords: [-18.7019, -66.1589],
  },
  {
    nombre: 'Templo Colonial San Juan Bautista',
    descripcion: 'Patrimonio arquitectónico colonial de Pocoata.',
    coords: [-18.7014, -66.1595],
  },
  {
    nombre: 'Ruta 6 hacia Llallagua',
    descripcion: 'Eje vial estratégico que conecta el municipio con el norte potosino.',
    coords: [-18.6968, -66.1542],
  },
];

@Component({
  selector: 'app-portal-ciudadano',
  imports: [RouterLink],
  templateUrl: './portal-ciudadano.component.html',
  styleUrl: './portal-ciudadano.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalCiudadanoComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly supabase = inject(SupabaseService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly mapaContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapaContainer');

  readonly codigoBusqueda = signal('');
  readonly estadoBusqueda = signal<EstadoBusqueda>('inicial');
  readonly tramite = signal<TramitePredio | null>(null);
  readonly mensajeError = signal<string | null>(null);

  readonly tiposTramite = signal<TipoTramite[]>([]);
  readonly cargandoCatalogo = signal(true);
  readonly errorCatalogo = signal<string | null>(null);
  readonly requisitosAbiertos = signal<number | null>(null);

  readonly pasos = PASOS_TRAMITE;
  readonly puntosInteres = PUNTOS_INTERES;

  private mapa?: LeafletMap;
  private destruido = false;
  private busquedaActual = 0;
  private resizeTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destruido = true;
      if (this.resizeTimer) {
        clearTimeout(this.resizeTimer);
      }
      this.mapa?.remove();
      this.mapa = undefined;
    });

    // Las peticiones y Leaflet se inicializan solo en el navegador: el portal
    // se prerenderiza en SSR y allí no debe haber acceso a window/red.
    afterNextRender(() => {
      void this.cargarCatalogo();
      void this.inicializarMapa();

      const suscripcion = this.route.queryParamMap.subscribe((params) => {
        const codigo = params.get('codigo');
        if (codigo) {
          this.codigoBusqueda.set(codigo);
          void this.buscar();
        }
      });
      this.destroyRef.onDestroy(() => suscripcion.unsubscribe());
    });
  }

  onCodigoInput(event: Event): void {
    this.codigoBusqueda.set((event.target as HTMLInputElement).value);
  }

  async buscar(): Promise<void> {
    const codigo = this.codigoBusqueda().trim();
    if (!codigo) {
      this.estadoBusqueda.set('inicial');
      this.tramite.set(null);
      return;
    }

    const solicitud = ++this.busquedaActual;
    this.estadoBusqueda.set('buscando');
    this.mensajeError.set(null);
    this.tramite.set(null);

    try {
      const resultado = await this.supabase.buscarTramitePorCodigo(codigo);
      if (solicitud !== this.busquedaActual) {
        return;
      }
      if (resultado) {
        this.tramite.set(resultado);
        this.estadoBusqueda.set('encontrado');
      } else {
        this.estadoBusqueda.set('no_encontrado');
      }
    } catch (error: unknown) {
      if (solicitud !== this.busquedaActual) {
        return;
      }
      this.mensajeError.set(
        error instanceof Error ? error.message : 'No se pudo consultar el trámite.',
      );
      this.estadoBusqueda.set('error');
    }
  }

  private async cargarCatalogo(): Promise<void> {
    this.cargandoCatalogo.set(true);
    this.errorCatalogo.set(null);
    try {
      this.tiposTramite.set(await this.supabase.getTiposTramite());
    } catch (error: unknown) {
      this.errorCatalogo.set(
        error instanceof Error ? error.message : 'No se pudo cargar el catálogo de trámites.',
      );
    } finally {
      this.cargandoCatalogo.set(false);
    }
  }

  toggleRequisitos(id: number): void {
    this.requisitosAbiertos.update((actual) => (actual === id ? null : id));
  }

  requisitos(tipo: TipoTramite): string[] {
    return requisitosComoLista(tipo.requisitos);
  }

  indicePaso(estado: string): number {
    const indice = PASOS_TRAMITE.indexOf(estado as EstadoTramite);
    return indice < 0 ? 0 : indice;
  }

  /** Muestra el nombre con el último carácter oculto (ej. Marcelin***). */
  enmascararSolicitante(nombre: string | null): string {
    if (!nombre) {
      return 'No disponible';
    }
    const limpio = nombre.trim();
    if (limpio.length < 5) {
      return `${limpio.slice(0, 2)}***`;
    }
    return `${limpio.slice(0, -1)}***`;
  }

  estadoClase(estado: string): string {
    switch (estado) {
      case 'Listo para recoger':
        return 'rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30';
      case 'Observado':
        return 'rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-300 ring-1 ring-red-500/30';
      case 'En revisión técnica':
        return 'rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/30';
      default:
        return 'rounded-full bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-300 ring-1 ring-blue-500/30';
    }
  }

  formatoFecha(valor: string | null | undefined): string {
    if (!valor) {
      return '-';
    }
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) {
      return valor;
    }
    return fecha.toLocaleDateString('es-BO', {
      year: 'numeric',
      month: 'long',
      day: '2-digit',
    });
  }

  formatoArancel(valor: number): string {
    return Number(valor).toLocaleString('es-BO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  private async inicializarMapa(): Promise<void> {
    // Normaliza el import dinámico (namespace/default) para evitar fallos en prod.
    const leafletModule = await import('leaflet');
    const L = ((leafletModule as any).default ?? leafletModule) as typeof import('leaflet');
    const contenedor = this.mapaContainer();
    if (this.destruido || !contenedor) {
      return;
    }

    const mapa = L.map(contenedor.nativeElement, {
      center: CENTRO_POCOATA as unknown as LatLngExpression,
      zoom: 15,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      touchZoom: false,
      keyboard: false,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(mapa);

    for (const punto of PUNTOS_INTERES) {
      L.circleMarker(punto.coords as unknown as LatLngExpression, {
        radius: 8,
        color: '#38bdf8',
        weight: 2,
        fillColor: '#0ea5e9',
        fillOpacity: 0.9,
      })
        .bindPopup(`<strong>${punto.nombre}</strong><br>${punto.descripcion}`)
        .addTo(mapa);
    }

    this.mapa = mapa;
    this.resizeTimer = setTimeout(() => {
      if (!this.destruido) {
        mapa.invalidateSize({ pan: false });
      }
    }, 150);
  }
}
