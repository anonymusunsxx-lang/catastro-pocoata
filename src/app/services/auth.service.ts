import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import type { Session, User } from '@supabase/supabase-js';
import { SupabaseService } from './supabase';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly supabaseService = inject(SupabaseService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly currentUser = signal<User | null>(null);
  private restoreVersion = 0;

  readonly user = this.currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this.currentUser() !== null);

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    // Mantiene el usuario sincronizado con Supabase en login, logout y refresco de token.
    this.supabaseService.client.auth.onAuthStateChange((_event, session) => {
      this.syncSession(session);
    });
    void this.restoreSession();
  }

  /** Inicia sesión con Supabase Auth para que RLS reconozca al usuario como authenticated. */
  async login(email: string, password: string): Promise<User> {
    const { data, error } = await this.supabaseService.client.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      throw error;
    }
    this.syncSession(data.session);
    return data.user;
  }

  /** Restaura la sesión persistida por Supabase tras recargar la página (F5). */
  async restoreSession(): Promise<boolean> {
    if (!this.isBrowser) {
      return this.isLoggedIn();
    }
    const version = ++this.restoreVersion;
    try {
      const session = await this.supabaseService.getSession();
      // Ignora restauraciones más antiguas para no sobrescribir un login reciente.
      if (version === this.restoreVersion) {
        this.syncSession(session);
      }
      return !!session;
    } catch {
      return false;
    }
  }

  /** Sincroniza el usuario actual con la sesión obtenida por el AuthGuard. */
  syncSession(session: Session | null): void {
    this.currentUser.set(session?.user ?? null);
  }

  /** Cierra la sesión en Supabase y limpia el estado local. */
  async logout(): Promise<void> {
    const { error } = await this.supabaseService.client.auth.signOut();
    this.syncSession(null);
    if (error) {
      throw error;
    }
  }
}
