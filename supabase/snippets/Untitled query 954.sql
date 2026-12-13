-- 1. Activar la extensión espacial PostGIS si no está activa
create extension if not exists postgis;

-- 2. Crear la tabla para tus elementos de texto de CAD
create table elementos_cad (
    id text primary key,             -- Guardará tu "_id" o "EntityHandle"
    layer text,                      -- Capa de AutoCAD (ej: "RGM")
    text_content text,               -- El texto original (ej: "RGMPCT2")
    latitud float8,
    longitud float8,
    geom geometry(Point, 4326)       -- Columna geométrica nativa de PostGIS
);

-- 3. Crear un índice espacial para que las consultas de mapa sean ultrarrápidas
create index elementos_cad_geom_idx on elementos_cad using gist (geom);