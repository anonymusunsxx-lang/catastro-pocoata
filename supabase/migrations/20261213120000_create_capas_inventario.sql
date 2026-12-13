create table if not exists public.capas_inventario (
  id integer primary key,
  capa text not null,
  categoria text not null
);

-- Devuelve el FeatureCollection GeoJSON de la capa indicada.
-- Se basa en public.mapa_geo (features con propiedades, geometría y capa).
create or replace function public.obtener_capa_geojson(p_capa_id integer)
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'type', 'FeatureCollection',
    'features', coalesce(
      (select jsonb_agg(
        jsonb_build_object(
          'type', 'Feature',
          'id', coalesce(feature_id, source_id),
          'properties', coalesce(properties, '{}'::jsonb),
          'geometry', st_asgeojson(geom)::jsonb
        )
      ) from public.mapa_geo
      where layer = (select capa from public.capas_inventario where id = p_capa_id)
      ), '[]'::jsonb)
    )
  );
$$;
