import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'verificar/:codigo',
    loadComponent: () =>
      import('./components/verificar-certificado/verificar-certificado.component').then(
        (m) => m.VerificarCertificadoComponent,
      ),
  },
  {
    path: 'portal',
    loadComponent: () =>
      import('./components/portal-ciudadano/portal-ciudadano.component').then(
        (m) => m.PortalCiudadanoComponent,
      ),
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./components/auth/auth.component').then((m) => m.AuthComponent),
  },
  {
    path: '',
    loadComponent: () =>
      import('./pages/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
