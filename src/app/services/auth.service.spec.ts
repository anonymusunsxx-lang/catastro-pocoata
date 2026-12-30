import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { Session, User } from '@supabase/supabase-js';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase';

const usuario = { id: 'user-1', email: 'ana@example.com' } as User;
const sesion = { user: usuario } as Session;

describe('AuthService', () => {
  let service: AuthService;
  let signInWithPassword: ReturnType<typeof vi.fn>;
  let getSession: ReturnType<typeof vi.fn>;
  let signOut: ReturnType<typeof vi.fn>;
  let sessionActual: Session | null;

  beforeEach(() => {
    sessionActual = null;
    signInWithPassword = vi.fn().mockResolvedValue({ data: { user: usuario, session: sesion }, error: null });
    getSession = vi.fn(async () => ({ data: { session: sessionActual }, error: null }));
    signOut = vi.fn().mockResolvedValue({ error: null });

    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupabaseService,
          useValue: {
            client: {
              auth: {
                signInWithPassword,
                getSession,
                signOut,
                onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
              },
            },
            getSession: async () => sessionActual,
          },
        },
      ],
    });
    service = TestBed.inject(AuthService);
  });

  it('se crea con isLoggedIn en false sin sesión', async () => {
    await service.restoreSession();
    expect(service).toBeTruthy();
    expect(service.isLoggedIn()).toBe(false);
  });

  it('login() usa signInWithPassword y activa la sesión', async () => {
    await service.login('ana@example.com', 'secreta');

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: 'ana@example.com',
      password: 'secreta',
    });
    expect(service.isLoggedIn()).toBe(true);
    expect(service.user()).toEqual(usuario);
  });

  it('restoreSession() recupera la sesión persistida', async () => {
    sessionActual = sesion;
    expect(await service.restoreSession()).toBe(true);
    expect(service.isLoggedIn()).toBe(true);
  });

  it('logout() llama a signOut y cierra la sesión', async () => {
    await service.login('ana@example.com', 'secreta');
    await service.logout();

    expect(signOut).toHaveBeenCalled();
    expect(service.isLoggedIn()).toBe(false);
  });
});
