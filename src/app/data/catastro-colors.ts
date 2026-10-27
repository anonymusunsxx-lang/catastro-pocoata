export const CATEGORY_COLORS: Readonly<Record<string, string>> = {
  Catastro: '#2563eb',
  'Vías y movilidad': '#f59e0b',
  Servicios: '#10b981',
  Topografía: '#0ea5e9',
  'Textos y anotaciones': '#ef4444',
  Cartografía: '#64748b',
  Arquitectura: '#8b5cf6',
  Auxiliares: '#94a3b8',
  'Sin capa': '#6b7280',
  'Otras capas': '#6b7280',
};

export function categoryColor(category: string): string {
  return CATEGORY_COLORS[category] ?? '#6b7280';
}
