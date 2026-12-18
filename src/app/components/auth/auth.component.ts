import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

export interface CredencialesAuth {
  readonly usuario: string;
  readonly password: string;
}

@Component({
  selector: 'app-auth',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly form = this.fb.group({
    usuario: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  // Oculta la contraseña por defecto; el botón de ojo la alterna.
  readonly ocultarContrasena = signal(true);

  alternarVisibilidadContrasena(): void {
    this.ocultarContrasena.update((oculto) => !oculto);
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const credenciales: CredencialesAuth = this.form.getRawValue();
    console.log('Credenciales de acceso:', credenciales);
    this.authService.login();

    // Al entrar por /login, el signal ya habilita el SIT; navegamos a la raíz
    // para mostrarlo (en el home embebido la navegación es un no-op).
    if (this.router.url.startsWith('/login')) {
      void this.router.navigateByUrl('/');
    }
  }
}
