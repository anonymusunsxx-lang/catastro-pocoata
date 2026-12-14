import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import type { ViviendaRelacionada } from '../data/catastro.types';

@Injectable({
  providedIn: 'root'
})
export class SupabaseService {
  private supabase: SupabaseClient;

  constructor() {
    // Inicializa el cliente local de Supabase
    this.supabase = createClient(environment.supabaseUrl, environment.supabaseKey);
  }

  // Ejemplo: Obtener todos los registros de una tabla
  async getTableData(tableName: string) {
    const { data, error } = await this.supabase
      .from(tableName)
      .select('*');
    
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

  // Actualizar una fila en una tabla por id
  async update(tableName: string, id: string | number, rowData: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await this.supabase.from(tableName).update(rowData).eq('id', id);
    if (error) throw error;
    return data;
  }

  // Eliminar una fila por id
  async remove(tableName: string, id: string | number): Promise<unknown> {
    const { data, error } = await this.supabase.from(tableName).delete().eq('id', id);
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
}

