import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { SupabaseService } from '../services/supabase';

/**
 * Espera a `supabase.auth.getSession()` antes de decidir si el usuario sigue
 * autenticado, evitando redirigir a /login por un flag local aún no restaurado
 * cuando se recarga la página (F5).
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  // En SSR/prerender no hay window.localStorage ni sesión de navegador.
  if (!isPlatformBrowser(inject(PLATFORM_ID))) {
    return true;
  }

  const authService = inject(AuthService);
  const supabaseService = inject(SupabaseService);
  const router = inject(Router);

  const { data, error } = await supabaseService.client.auth.getSession();
  authService.syncSession(error ? null : data.session);

  return authService.isLoggedIn()
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};
