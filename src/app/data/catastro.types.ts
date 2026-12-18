export interface CatastroLayer {
  readonly index: number;
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly category: string;
  readonly file: string;
  readonly count: number;
  readonly geoCount: number;
  readonly localCount: number;
  readonly types: readonly string[];
}

export interface CatastroManifest {
  readonly name: string;
  readonly source: string;
  readonly crs: string;
  readonly totalCount: number;
  readonly layers: readonly CatastroLayer[];
  readonly searchIndex: string;
  readonly mainBounds: readonly (readonly [number, number])[];
  readonly defaultCenter: readonly [number, number];
  readonly defaultZoom: number;
}

export interface CatastroSearchLayerRef {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly file: string;
}

export type CatastroSearchItem = readonly [
  handle: string,
  layerIndex: number,
  searchText: string,
  label: string,
  lat: number,
  lng: number,
  geo: 0 | 1,
  geometryType: string,
];

export interface CatastroSearchIndex {
  readonly version: number;
  readonly layers: readonly CatastroSearchLayerRef[];
  readonly items: readonly CatastroSearchItem[];
}

export interface CatastroFeatureProperties {
  readonly [key: string]: unknown;
  readonly Layer?: string;
  readonly EntityHandle?: string;
  readonly Text?: string;
  readonly name?: string;
  readonly Color?: number;
  readonly SubClasses?: string;
  readonly Linetype?: string;
  readonly _geo?: boolean;
  readonly _id?: string;
}

export interface CatastroGeometry {
  readonly type: string;
  readonly coordinates?: unknown;
  readonly geometries?: readonly CatastroGeometry[];
}

export interface CatastroFeature {
  readonly type: 'Feature';
  readonly id?: string;
  readonly properties: CatastroFeatureProperties;
  readonly geometry: CatastroGeometry | null;
}

export interface CatastroFeatureCollection {
  readonly type: 'FeatureCollection';
  readonly features: readonly CatastroFeature[];
}

export interface CatastroSearchResult 
{
  readonly handle: string;
  readonly layerIndex: number;
  readonly layer: CatastroLayer;
  readonly label: string;
  readonly searchText: string;
  readonly lat: number;
  readonly lng: number;
  readonly geo: boolean;
  readonly geometryType: string;
  readonly score: number;
}

export interface SelectedCatastroFeature {
  readonly feature: CatastroFeature;
  readonly layer: CatastroLayer;
}

export interface CatastroFocus {
  readonly center: readonly [number, number];
  readonly bounds: readonly (readonly [number, number])[] | null;
}

export interface Propietario {
  readonly id_propietario: number;
  readonly nombre_completo: string;
  readonly documento_identidad: string;
  readonly telefono: string;
  readonly email: string;
}

export interface Vivienda {
  readonly id_vivienda: number;
  readonly id_propietario: number;
  readonly elemento_id: number;
  readonly direccion: string;
  readonly tipo_propiedad: string;
  readonly metros_terreno: number;
  readonly valor_m2_construido: number;
  readonly valor_m2_terreno: number;
  readonly fecha_registro: string;
  // Campos del Certificado de Registro y Avalúo Catastral.
  readonly numero_certificado: string | null;
  readonly codigo_catastral: string | null;
  readonly matricula_propiedad: string | null;
  readonly numero_testimonio: string | null;
  readonly superficie_testimonio: number | null;
  readonly patron_asentamiento: string | null;
  readonly colindancia_norte: string | null;
  readonly colindancia_sur: string | null;
  readonly colindancia_este: string | null;
  readonly colindancia_oeste: string | null;
}

export interface Ambiente {
  readonly id_ambiente: number;
  readonly id_vivienda: number;
  readonly nombre_ambiente: string;
  readonly nivel_piso: number;
  readonly es_construido: boolean;
  readonly largo: number;
  readonly ancho: number;
  readonly area_manual: number;
  readonly metros_cuadrados: number;
}

/** Resultado de la consulta anidada: una vivienda con su propietario y todos sus ambientes. */
export interface ViviendaRelacionada extends Vivienda {
  readonly propietarios: Propietario | null;
  readonly ambientes: readonly Ambiente[];
}

export type EstadoTramite =
  | 'Ingresado'
  | 'En revisión técnica'
  | 'Observado'
  | 'Listo para recoger';

/** Valor genérico devuelto por una columna jsonb de PostgreSQL. */
export type ValorJson =
  | string
  | number
  | boolean
  | null
  | readonly ValorJson[]
  | { readonly [clave: string]: ValorJson };

/** Espejo exacto de public.tipos_tramite. */
export interface TipoTramite {
  readonly id: number;
  readonly nombre: string;
  readonly descripcion: string | null;
  readonly requisitos: ValorJson | null;
  readonly arancel_bs: number;
  readonly plazo_dias: number | null;
}

/** Espejo exacto de public.tramites_predio (la relación se obtiene por el FK tipo_tramite_id). */
export interface TramitePredio {
  readonly id: number;
  readonly codigo_seguimiento: string | null;
  readonly elemento_id: number;
  readonly tipo_tramite_id: number;
  readonly solicitante_nombre: string | null;
  readonly solicitante_ci: string | null;
  readonly estado: string;
  readonly tecnico_asignado: string | null;
  readonly observaciones: string | null;
  readonly fecha_ingreso: string;
  readonly fecha_actualizacion: string | null;
  readonly tipos_tramite?: TipoTramite | null;
}

export interface CertificadoVerificacion {
  readonly numero_certificado: string | null;
  readonly codigo_catastral: string | null;
  readonly direccion: string;
  readonly tipo_propiedad: string;
  readonly metros_terreno: number | null;
  readonly fecha_registro: string;
  readonly propietarios: Pick<Propietario, 'nombre_completo' | 'documento_identidad'> | null;
  readonly ambientes: readonly {
    readonly es_construido: boolean;
    readonly metros_cuadrados: number | null;
  }[];
}
