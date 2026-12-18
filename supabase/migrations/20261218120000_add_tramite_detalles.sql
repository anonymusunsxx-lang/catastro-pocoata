-- Alineación idempotente con el esquema real de public.tipos_tramite y
-- public.tramites_predio. Todas las sentencias son seguras de re-ejecutar.

alter table public.tipos_tramite
  add column if not exists plazo_dias integer;

alter table public.tramites_predio
  add column if not exists codigo_seguimiento varchar,
  add column if not exists solicitante_nombre varchar,
  add column if not exists solicitante_ci varchar,
  add column if not exists tecnico_asignado varchar,
  add column if not exists fecha_actualizacion timestamptz not null default now();

comment on column public.tipos_tramite.requisitos is 'Lista de requisitos en formato jsonb.';
comment on column public.tramites_predio.codigo_seguimiento is 'Código público de seguimiento (ej. TRM-2026-0001).';
comment on column public.tramites_predio.solicitante_nombre is 'Nombre del solicitante del trámite.';
comment on column public.tramites_predio.solicitante_ci is 'Documento de identidad del solicitante.';
comment on column public.tramites_predio.tecnico_asignado is 'Técnico municipal asignado al trámite.';
comment on column public.tramites_predio.fecha_actualizacion is 'Última modificación del trámite.';

create unique index if not exists tramites_predio_codigo_seguimiento_idx
  on public.tramites_predio (codigo_seguimiento)
  where codigo_seguimiento is not null;

update public.tipos_tramite
set plazo_dias = case nombre
  when 'Certificado Catastral' then 3
  when 'Transferencia de Dominio' then 10
  when 'Subdivisión de Lote' then 20
  else plazo_dias
end
where plazo_dias is null;
