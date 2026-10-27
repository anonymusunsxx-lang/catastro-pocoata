import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Lote, lotesFicticios } from '../../data/lotes-ficticios';
import { MapComponent } from '../map/map.component';

export interface BusquedaCatastro {
  readonly codigoCatastral: string;
  readonly direccion: string;
}

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]/g, '');
}

@Component({
  selector: 'app-search-form',
  imports: [ReactiveFormsModule, MapComponent],
  templateUrl: './search-form.component.html',
  styleUrl: './search-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly search = output<BusquedaCatastro>();

  readonly showMap = signal(false);
  readonly loteEncontrado = signal<Lote | null>(null);
  readonly coordsLote = computed(() => this.loteEncontrado()?.coords ?? null);

  readonly form = this.fb.group({
    codigoCatastral: ['', [Validators.required]],
    direccion: ['', [Validators.required]],
  });

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const valores = this.form.getRawValue();
    this.loteEncontrado.set(this.buscarLote(valores.codigoCatastral, valores.direccion));
    this.showMap.set(true);
    this.search.emit(valores);
  }

  private buscarLote(codigoCatastral: string, direccion: string): Lote | null {
    const codigo = normalizar(codigoCatastral);
    const direccionBuscada = normalizar(direccion);

    return (
      lotesFicticios.find(
        (lote) =>
          normalizar(lote.id) === codigo ||
          (direccionBuscada.length > 0 && normalizar(lote.direccion).includes(direccionBuscada)),
      ) ?? null
    );
  }
}
