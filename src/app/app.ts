import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  // Inicializa AuthService al arrancar la app para registrar onAuthStateChange
  // y restaurar la sesión en cualquier ruta.
  private readonly authService = inject(AuthService);
}
