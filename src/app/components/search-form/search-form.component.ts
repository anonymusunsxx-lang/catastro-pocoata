import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import type { CatastroSearchResult } from '../../data/catastro.types';
import { CatastroDataService } from '../../services/catastro-data.service';

@Component({
  selector: 'app-search-form',
  imports: [ReactiveFormsModule],
  templateUrl: './search-form.component.html',
  styleUrl: './search-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dataService = inject(CatastroDataService);

  readonly form = this.fb.group({
    codigoCatastral: [''],
    direccion: [''],
  });

  readonly searching = signal(false);
  readonly searchError = signal<string | null>(null);
  readonly resultados = signal<readonly CatastroSearchResult[]>([]);
  readonly busquedaRealizada = signal(false);
  readonly busquedaVacia = signal(false);

  onSubmit(): void {
    const { codigoCatastral, direccion } = this.form.getRawValue();

    if (codigoCatastral.trim().length === 0 && direccion.trim().length === 0) {
      this.busquedaVacia.set(true);
      this.form.markAllAsTouched();
      return;
    }

    this.busquedaVacia.set(false);
    this.busquedaRealizada.set(true);
    this.searching.set(true);
    this.searchError.set(null);
    this.resultados.set([]);

    void this.dataService
      .search(codigoCatastral, direccion)
      .then((resultados) => {
        this.resultados.set(resultados);
      })
      .catch((error: unknown) => {
        this.searchError.set(
          error instanceof Error ? error.message : 'No se pudo realizar la búsqueda.',
        );
      })
      .finally(() => {
        this.searching.set(false);
      });
  }

  seleccionar(resultado: CatastroSearchResult): void {
    void this.dataService.selectSearchResult(resultado).catch((error: unknown) => {
      this.searchError.set(
        error instanceof Error ? error.message : 'No se pudo abrir la entidad seleccionada.',
      );
    });
  }

  limpiar(): void {
    this.form.reset();
    this.resultados.set([]);
    this.busquedaRealizada.set(false);
    this.busquedaVacia.set(false);
    this.searchError.set(null);
    this.dataService.clearSelection();
  }
}
