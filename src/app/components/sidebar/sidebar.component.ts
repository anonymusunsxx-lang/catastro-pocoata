import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MapLayerService } from '../../services/map-layer.service';

interface CapaMenu {
  readonly id: string;
  readonly label: string;
}

@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  readonly mapLayerService = inject(MapLayerService);

  readonly capas: readonly CapaMenu[] = [
    { id: 'base', label: 'Mapa Base Urbano' },
    { id: 'suelos', label: 'Uso de Suelos / Zonificación' },
    { id: 'riesgos', label: 'Mapa de Riesgos y Cuencas' },
  ];

  selectLayer(layer: string): void {
    this.mapLayerService.setLayer(layer);
  }
}
