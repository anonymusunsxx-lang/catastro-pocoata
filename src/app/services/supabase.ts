import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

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
}

