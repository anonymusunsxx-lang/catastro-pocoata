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
  // Registra onAuthStateChange y restaura la sesión al arrancar cualquier ruta.
  private readonly authService = inject(AuthService);

  constructor() {
    void this.authService.restoreSession();
  }
}
