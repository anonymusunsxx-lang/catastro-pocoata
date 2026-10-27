export type RolCatastro = 'ciudadano' | 'inspector' | 'administrador';

export interface Perfil {
  id: string;
  nombre_completo: string;
  rol: RolCatastro;
  actualizado_en: string;
}

export interface Predio {
  id: number;
  codigo_catastral: string;
  propietario_id: string | null;
  direccion: string;
  superficie_m2: number;
  coordenadas_geojson?: any;
  creado_en: string;
}