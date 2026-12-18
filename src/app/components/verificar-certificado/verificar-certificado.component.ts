import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { CertificadoVerificacion } from '../../data/catastro.types';
import { SupabaseService } from '../../services/supabase';

type EstadoVerificacion = 'cargando' | 'valido' | 'invalido' | 'error';

@Component({
  selector: 'app-verificar-certificado',
  imports: [RouterLink],
  templateUrl: './verificar-certificado.component.html',
  styleUrl: './verificar-certificado.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerificarCertificadoComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly supabase = inject(SupabaseService);

  readonly estado = signal<EstadoVerificacion>('cargando');
  readonly codigoConsultado = signal('');
  readonly certificado = signal<CertificadoVerificacion | null>(null);
  readonly mensajeError = signal<string | null>(null);

  readonly superficieConstruida = computed(() =>
    (this.certificado()?.ambientes ?? []).reduce(
      (total, ambiente) =>
        total + (ambiente.es_construido ? Number(ambiente.metros_cuadrados ?? 0) : 0),
      0,
    ),
  );

  constructor() {
    const codigo = this.decodificar(this.route.snapshot.paramMap.get('codigo') ?? '');
    this.codigoConsultado.set(codigo);

    if (!codigo) {
      this.estado.set('invalido');
      return;
    }
    void this.verificar(codigo);
  }

  private decodificar(valor: string): string {
    try {
      return decodeURIComponent(valor).trim();
    } catch {
      return valor.trim();
    }
  }

  private async verificar(codigo: string): Promise<void> {
    this.estado.set('cargando');
    try {
      const resultado = await this.supabase.getCertificadoPorNumero(codigo);
      if (resultado) {
        this.certificado.set(resultado);
        this.estado.set('valido');
      } else {
        this.estado.set('invalido');
      }
    } catch (e) {
      this.mensajeError.set(
        e instanceof Error ? e.message : 'No se pudo verificar el certificado.',
      );
      this.estado.set('error');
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

  formatoNumero(valor: number | null | undefined): string {
    if (valor === null || valor === undefined || !Number.isFinite(valor)) {
      return '-';
    }
    return valor.toLocaleString('es-BO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
}
