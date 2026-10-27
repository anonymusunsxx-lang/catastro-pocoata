import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { categoryColor } from '../../data/catastro-colors';
import { featureCenter, plainText } from '../../data/catastro-geometry';
import { CatastroDataService } from '../../services/catastro-data.service';

interface Propiedad {
  readonly key: string;
  readonly value: string;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return 'â€”';
  }
  if (typeof value === 'string') {
    return value.length > 0 ? value : 'â€”';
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

  colorFor(categoria: string): string {
    return categoryColor(categoria);
  }

  cerrar(): void {
    this.dataService.clearSelection();
  }
}
