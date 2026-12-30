import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import type { Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase';

const SESSION_STORAGE_KEY = 'catastro_auth_session';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly supabaseService = inject(SupabaseService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly loggedIn = signal(false);
  private readonly currentUser = signal<Session['user'] | null>(null);
  private restorePromise?: Promise<boolean>;

  readonly isLoggedIn = this.loggedIn.asReadonly();
  readonly user = this.currentUser.asReadonly();

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    // Restaura de forma síncrona el estado local para evitar parpadeo del login al recargar.
    this.loggedIn.set(this.readLocalSession());
    void this.restoreSession();

    // Mantiene el usuario sincronizado con Supabase en login, logout y refresco de token.
    this.supabaseService.client.auth.onAuthStateChange((event, session) => {
      this.syncSession(session, event === 'SIGNED_OUT');
    });
  }

  /** Espera a Supabase antes de decidir si la sesión sigue activa (usado por el AuthGuard). */
  async restoreSession(): Promise<boolean> {
    if (!this.isBrowser) {
      return this.loggedIn();
    }
    if (!this.restorePromise) {
      this.restorePromise = this.supabaseService
        .getSession()
        .then((session) => {
          this.syncSession(session);
          return this.loggedIn();
        })
        .catch(() => this.loggedIn())
        .finally(() => {
          this.restorePromise = undefined;
        });
    }
    return this.restorePromise;
  }

  /** Aplica la sesión de Supabase (o el fallback local) a los signals del servicio. */
  syncSession(session: Session | null, forceSignOut = false): void {
    if (forceSignOut) {
      this.writeLocalSession(false);
      this.currentUser.set(null);
      this.loggedIn.set(false);
      return;
    }

    if (session?.user) {
      this.writeLocalSession(true);
      this.currentUser.set(session.user);
      this.loggedIn.set(true);
      return;
    }

    // Sin sesión de Supabase: conserva el acceso local iniciado por el formulario.
    const localSession = this.isBrowser && this.readLocalSession();
    this.currentUser.set(null);
    this.loggedIn.set(localSession);
  }

  login(): void {
    this.writeLocalSession(true);
    this.loggedIn.set(true);
  }

  logout(): void {
    this.writeLocalSession(false);
    this.currentUser.set(null);
    this.loggedIn.set(false);
    if (this.isBrowser) {
      void this.supabaseService.client.auth.signOut();
    }
  }

  private readLocalSession(): boolean {
    try {
      return window.localStorage.getItem(SESSION_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private writeLocalSession(active: boolean): void {
    if (!this.isBrowser) {
      return;
    }
    try {
      if (active) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, 'true');
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignora errores de almacenamiento (modo privado, cuota, etc.).
    }
  }
}
