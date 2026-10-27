export interface Lote {
  readonly id: string;
  readonly propietario: string;
  readonly superficie: string;
  readonly deuda: string;
  readonly coords: readonly [number, number];
  readonly direccion: string;
}

export const lotesFicticios: readonly Lote[] = [
  {
    id: '5-6-7',
    propietario: 'Juan Carlos Mamani',
    superficie: '250 m²',
    deuda: '0 BOB (Al día)',
    coords: [-16.4897, -68.1193],
    direccion: 'Av. Mariscal Santa Cruz #1230',
  },
  {
    id: '5-6-8',
    propietario: 'María Elena Quispe',
    superficie: '410 m²',
    deuda: '1,250 BOB (Gestión 2025)',
    coords: [-16.4925, -68.1215],
    direccion: 'Calle Mercado esq. Socabaya',
  },
  {
    id: '3-12-4',
    propietario: 'Inmobiliaria San José',
    superficie: '1,200 m²',
    deuda: '14,800 BOB (En mora)',
    coords: [-16.487, -68.115],
    direccion: 'Av. Arce, Edificio Multicentro',
  },
];
