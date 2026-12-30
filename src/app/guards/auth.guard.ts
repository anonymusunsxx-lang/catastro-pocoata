import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { SupabaseService } from '../services/supabase';

/**
 * Espera a `supabase.auth.getSession()` antes de decidir si la sesión sigue
 * activa, evitando redirigir a /login por un estado aún no restaurado al recargar.
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  // En SSR/prerender no hay window.localStorage ni sesión de navegador.
  if (!isPlatformBrowser(inject(PLATFORM_ID))) {
    return true;
  }

  const authService = inject(AuthService);
  const supabaseService = inject(SupabaseService);
  const router = inject(Router);

  const { data } = await supabaseService.client.auth.getSession();
  authService.syncSession(data.session);

  return data.session
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};
