import type { ValorJson } from './catastro.types';

/**
 * Normaliza la columna jsonb `requisitos` (arreglo, objeto o texto plano)
 * a una lista de cadenas lista para mostrar.
 */
export function requisitosComoLista(valor: ValorJson | null | undefined): string[] {
  if (valor === null || valor === undefined) {
    return [];
  }
  if (typeof valor === 'string') {
    return valor
      .split(/[\n;]+|,/)
      .map((requisito) => requisito.trim())
      .filter((requisito) => requisito.length > 0);
  }
  if (Array.isArray(valor)) {
    return valor.flatMap((item) => requisitosComoLista(item));
  }
  if (typeof valor === 'object') {
    return Object.values(valor).flatMap((item) => requisitosComoLista(item));
  }
  return [String(valor)];
}
