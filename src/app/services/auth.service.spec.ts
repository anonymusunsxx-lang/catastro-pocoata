import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AuthService);
  });

  it('se crea con isLoggedIn en false', () => {
    expect(service).toBeTruthy();
    expect(service.isLoggedIn()).toBe(false);
  });

  it('login() cambia isLoggedIn a true', () => {
    service.login();
    expect(service.isLoggedIn()).toBe(true);
  });

  it('logout() devuelve isLoggedIn a false', () => {
    service.login();
    service.logout();
    expect(service.isLoggedIn()).toBe(false);
  });
});
