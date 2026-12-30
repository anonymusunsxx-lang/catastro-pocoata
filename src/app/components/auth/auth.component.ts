import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
  private readonly route = inject(ActivatedRoute);

  readonly form = this.fb.group({
    usuario: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  // Oculta la contraseña por defecto; el botón de ojo la alterna.
  readonly ocultarContrasena = signal(true);
  readonly submitting = signal(false);
  readonly errorAcceso = signal<string | null>(null);

  constructor() {
    // Si ya existe una sesión válida al recargar /login, regresa al visor.
    void this.authService.restoreSession().then((autenticado) => {
      if (autenticado && this.router.url.startsWith('/login')) {
        void this.router.navigateByUrl('/');
      }
    });
  }

  alternarVisibilidadContrasena(): void {
    this.ocultarContrasena.update((oculto) => !oculto);
  }

  async onSubmit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.errorAcceso.set(null);
    this.submitting.set(true);
    try {
      const credenciales: CredencialesAuth = this.form.getRawValue();
      await this.authService.login(credenciales.usuario, credenciales.password);

      if (this.router.url.startsWith('/login')) {
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const destino = returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/';
        await this.router.navigateByUrl(destino);
      }
    } catch (error) {
      this.errorAcceso.set(
        error instanceof Error
          ? error.message
          : 'No se pudo iniciar sesión. Verifica tus credenciales.',
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
