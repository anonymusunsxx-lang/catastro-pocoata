import { Injectable } from '@angular/core';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import type {
  CertificadoVerificacion,
  EstadoTramite,
  TipoTramite,
  TramitePredio,
  ViviendaRelacionada,
} from '../data/catastro.types';

@Injectable({
  providedIn: 'root'
})
export class SupabaseService {
  private supabase: SupabaseClient;

  constructor() {
    // Persiste la sesión en localStorage para que sobreviva a F5 / recargas.
    // En SSR/prerender no existe `window`, por lo que se omite el storage.
    const storage = typeof window !== 'undefined' ? window.localStorage : undefined;
    this.supabase = createClient(environment.supabaseUrl, environment.supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage,
      },
    });
  }

  /** Cliente crudo, expuesto para el AuthGuard y la sincronización de sesión. */
  get client(): SupabaseClient {
    return this.supabase;
  }

  /** Recupera la sesión persistida por Supabase (útil tras recargar la página). */
  async getSession(): Promise<Session | null> {
    const { data, error } = await this.supabase.auth.getSession();
    return error ? null : data.session;
  }

  // Ejemplo: Obtener todos los registros de una tabla, opcionalmente filtrados.
  async getTableData(tableName: string, filters?: Record<string, unknown>) {
    let query = this.supabase.from(tableName).select('*');
    if (filters) {
      for (const [column, value] of Object.entries(filters)) {
        query = query.eq(column, value);
      }
    }

    const { data, error } = await query;

    if (error) throw error;
    return data;
  }

  // Ejemplo: Insertar un nuevo registro
  async insertRow(tableName: string, rowData: any) {
    const { data, error } = await this.supabase
      .from(tableName)
      .insert([rowData]);

    if (error) throw error;
    return data;
  }

  // Ejecutar una función RPC de Supabase
  async rpc(fn: string, params: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await this.supabase.rpc(fn, params);
    if (error) throw error;
    return data;
  }

  // Actualizar una fila en una tabla por id.
  // idColumn: nombre de la llave primaria de la tabla ('id', 'id_propietario', 'id_vivienda', 'id_ambiente', ...).
  async update(tableName: string, id: string | number, rowData: Record<string, unknown>, idColumn = 'id'): Promise<unknown> {
    const { data, error } = await this.supabase.from(tableName).update(rowData).eq(idColumn, id);
    if (error) throw error;
    return data;
  }

  // Eliminar una fila por id.
  // idColumn: nombre de la llave primaria de la tabla.
  async remove(tableName: string, id: string | number, idColumn = 'id'): Promise<unknown> {
    const { data, error } = await this.supabase.from(tableName).delete().eq(idColumn, id);
    if (error) throw error;
    return data;
  }

  // Insertar una fila en una tabla
  async insert(tableName: string, rowData: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await this.supabase.from(tableName).insert([rowData]);
    if (error) throw error;
    return data;
  }

  // Consulta una vivienda por elemento_id, trayendo en una sola petición
  // su propietario (relación 1:1) y todos sus ambientes (relación 1:N).
  async getViviendaByElementoId(elementoId: number): Promise<ViviendaRelacionada | null> {
    const { data, error } = await this.supabase
      .from('viviendas')
      .select('*, propietarios(*), ambientes(*)')
      .eq('elemento_id', elementoId)
      .maybeSingle();

    if (error) throw error;
    return (data as ViviendaRelacionada | null) ?? null;
  }

  async getTiposTramite(): Promise<TipoTramite[]> {
    const { data, error } = await this.supabase
      .from('tipos_tramite')
      .select('id, nombre, descripcion, requisitos, arancel_bs, plazo_dias')
      .order('nombre', { ascending: true });

    if (error) throw error;
    return (data ?? []) as TipoTramite[];
  }

  /** Búsqueda pública por código de seguimiento (case-insensitive). */
  async buscarTramitePorCodigo(codigo: string): Promise<TramitePredio | null> {
    const { data, error } = await this.supabase
      .from('tramites_predio')
      .select(
        'id, codigo_seguimiento, elemento_id, tipo_tramite_id, solicitante_nombre, solicitante_ci, estado, tecnico_asignado, observaciones, fecha_ingreso, fecha_actualizacion, tipos_tramite!tipo_tramite_id(nombre, arancel_bs, plazo_dias)',
      )
      .ilike('codigo_seguimiento', codigo.trim())
      .maybeSingle();

    if (error) throw error;
    return data as unknown as TramitePredio | null;
  }

  /** Bandeja general del visor: todos los expedientes, con su tipo de trámite. */
  async getTramitesGenerales(): Promise<TramitePredio[]> {
    const { data, error } = await this.supabase
      .from('tramites_predio')
      .select(
        'id, codigo_seguimiento, elemento_id, tipo_tramite_id, solicitante_nombre, solicitante_ci, estado, tecnico_asignado, observaciones, fecha_ingreso, fecha_actualizacion, tipos_tramite!tipo_tramite_id(id, nombre, descripcion, requisitos, arancel_bs, plazo_dias)',
      )
      .order('fecha_ingreso', { ascending: false });

    if (error) throw error;
    // PostgREST devuelve la relación N:1 como objeto; el inferidor de supabase-js
    // la tipa como arreglo, por eso se normaliza el tipo aquí.
    return (data ?? []) as unknown as TramitePredio[];
  }

  async getTramitesByElementoId(elementoId: number): Promise<TramitePredio[]> {
    const { data, error } = await this.supabase
      .from('tramites_predio')
      .select(
        'id, codigo_seguimiento, elemento_id, tipo_tramite_id, solicitante_nombre, solicitante_ci, estado, tecnico_asignado, observaciones, fecha_ingreso, fecha_actualizacion, tipos_tramite!tipo_tramite_id(id, nombre, descripcion, requisitos, arancel_bs, plazo_dias)',
      )
      .eq('elemento_id', elementoId)
      .order('fecha_ingreso', { ascending: false });

    if (error) throw error;
    // PostgREST devuelve la relación N:1 como objeto; el inferidor de supabase-js
    // la tipa como arreglo, por eso se normaliza el tipo aquí.
    return (data ?? []) as unknown as TramitePredio[];
  }

  async crearTramitePredio(payload: {
    codigo_seguimiento: string;
    elemento_id: number;
    tipo_tramite_id: number;
    solicitante_nombre: string | null;
    solicitante_ci: string | null;
    estado: EstadoTramite;
    tecnico_asignado: string | null;
    observaciones: string | null;
  }): Promise<TramitePredio> {
    const { data, error } = await this.supabase
      .from('tramites_predio')
      .insert([payload])
      .select(
        'id, codigo_seguimiento, elemento_id, tipo_tramite_id, solicitante_nombre, solicitante_ci, estado, tecnico_asignado, observaciones, fecha_ingreso, fecha_actualizacion, tipos_tramite!tipo_tramite_id(id, nombre, descripcion, requisitos, arancel_bs, plazo_dias)',
      )
      .single();

    if (error) throw error;
    return data as unknown as TramitePredio;
  }

  async actualizarTramite(
    idTramite: number,
    patch: { estado?: EstadoTramite; observaciones?: string | null },
  ): Promise<void> {
    const { error } = await this.supabase
      .from('tramites_predio')
      .update({ ...patch, fecha_actualizacion: new Date().toISOString() })
      .eq('id', idTramite);

    if (error) throw error;
  }

  async actualizarEstadoTramite(idTramite: number, estado: EstadoTramite): Promise<void> {
    await this.actualizarTramite(idTramite, { estado });
  }

  async getCertificadoPorNumero(
    numeroCertificado: string,
  ): Promise<CertificadoVerificacion | null> {
    const { data, error } = await this.supabase
      .from('viviendas')
      .select(
        'numero_certificado, codigo_catastral, direccion, tipo_propiedad, metros_terreno, fecha_registro, propietarios(nombre_completo, documento_identidad), ambientes(metros_cuadrados, es_construido)',
      )
      .eq('numero_certificado', numeroCertificado)
      .maybeSingle();

    if (error) throw error;
    return (data as CertificadoVerificacion | null) ?? null;
  }
}
