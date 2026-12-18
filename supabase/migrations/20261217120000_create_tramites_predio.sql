-- Catálogo de tipos de trámite y registro de trámites por predio.
-- Las columnas coinciden exactamente con el esquema publicado en PostgreSQL.

create table if not exists public.tipos_tramite (
  id integer generated always as identity primary key,
  nombre varchar not null,
  descripcion text,
  requisitos jsonb,
  arancel_bs numeric not null default 0,
  plazo_dias integer
);

create table if not exists public.tramites_predio (
  id bigint generated always as identity primary key,
  codigo_seguimiento varchar,
  elemento_id bigint not null,
  tipo_tramite_id integer not null
    references public.tipos_tramite(id) on delete restrict,
  solicitante_nombre varchar,
  solicitante_ci varchar,
  estado varchar not null default 'Ingresado',
  tecnico_asignado varchar,
  observaciones text,
  fecha_ingreso timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);

create index if not exists tramites_predio_elemento_id_idx on public.tramites_predio (elemento_id);
create index if not exists tramites_predio_tipo_tramite_id_idx on public.tramites_predio (tipo_tramite_id);
create unique index if not exists tramites_predio_codigo_seguimiento_idx
  on public.tramites_predio (codigo_seguimiento)
  where codigo_seguimiento is not null;

alter table public.tipos_tramite enable row level security;
alter table public.tramites_predio enable row level security;

create policy "Acceso total tipos_tramite" on public.tipos_tramite
  for all using (true) with check (true);
create policy "Acceso total tramites_predio" on public.tramites_predio
  for all using (true) with check (true);

-- Datos de ejemplo (seguros de re-ejecutar).
insert into public.tipos_tramite (nombre, descripcion, requisitos, arancel_bs, plazo_dias)
select
  'Certificado Catastral',
  'Emisión de certificado de registro y avalúo catastral.',
  '["Fotocopia de C.I.", "Documento de propiedad", "Plano aprobado"]'::jsonb,
  150,
  3
where not exists (
  select 1 from public.tipos_tramite where nombre = 'Certificado Catastral'
);

insert into public.tipos_tramite (nombre, descripcion, requisitos, arancel_bs, plazo_dias)
select
  'Transferencia de Dominio',
  'Registro de cambio de titular del predio.',
  '["Testimonio de propiedad", "C.I. comprador y vendedor", "Certificado catastral vigente"]'::jsonb,
  350,
  10
where not exists (
  select 1 from public.tipos_tramite where nombre = 'Transferencia de Dominio'
);

insert into public.tipos_tramite (nombre, descripcion, requisitos, arancel_bs, plazo_dias)
select
  'Subdivisión de Lote',
  'Trámite de subdivisión de predio urbano/rural.',
  '["Plano de subdivisión", "Memorial", "Certificado catastral", "Pago de tasas"]'::jsonb,
  500,
  20
where not exists (
  select 1 from public.tipos_tramite where nombre = 'Subdivisión de Lote'
);
