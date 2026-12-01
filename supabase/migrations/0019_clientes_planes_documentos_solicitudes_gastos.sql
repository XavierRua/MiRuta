-- =============================================================
-- MiRuta · 0019 · Empresas, planes y clientes (decisiones del 1 de diciembre de 2026, docs/definicion.md)
--   1. Registro del cliente: persona jurídica (NIT + dígito de verificación) o natural (cédula), nombre corto,
--      dirección con ubicación, representante legal, correos, teléfono principal y dos contactos (nombre y cargo).
--   2. Documentos del cliente con versiones (los sube también el administrador de la empresa; solo el de la
--      aplicación borra) y aviso al administrador de la aplicación.
--   3. Cambio de administrador por solicitud con soporte (carta, o correo desde el correo registrado),
--      aprobada o rechazada por el administrador de la aplicación. Al aprobar, el anterior pierde el acceso.
--   4. Planes editables (trabajadores en número par, valor mensual y anual opcional). Subir y bajar de plan.
--   5. Prueba gratis y días adicionales por cliente, con avisos (3 días antes, el último día y al suspender).
--   6. Gastos de la plataforma y resultado de cada mes.
--   7. Una sola prueba por NIT o cédula y búsqueda de coincidencias.
--   El logo de la empresa lo cambia solo el administrador de la aplicación (sale de Configuración).
-- Requiere 0001 a 0018.
-- =============================================================

-- =============================================================
-- 0. Personas inactivas no tienen acceso (al aprobar un cambio, el administrador anterior queda inactivo)
-- =============================================================
create or replace function mi_empresa() returns uuid
language sql stable security definer set search_path = public as $$
  select empresa_id from perfiles where id = auth.uid() and activo
$$;
create or replace function mi_rol() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid() and activo
$$;

-- =============================================================
-- 1. PLANES
-- =============================================================
create table planes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 3 and 60),
  trabajadores integer not null unique check (trabajadores >= 2 and trabajadores % 2 = 0),
  valor_mensual integer not null check (valor_mensual > 0),          -- pesos, IVA aparte
  valor_anual integer check (valor_anual is null or valor_anual < valor_mensual * 12),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table planes enable row level security;
create policy planes_leer on planes for select using (auth.uid() is not null);
create policy planes_plataforma on planes for all using (mi_rol() = 'superadmin') with check (mi_rol() = 'superadmin');

insert into planes (nombre, trabajadores, valor_mensual, valor_anual) values
  ('Inicio', 2, 49900, 499000),
  ('Básico', 4, 89900, 899000),
  ('Pyme 6', 6, 124900, 1249000),
  ('Pyme 10', 10, 189900, 1899000),
  ('Crecimiento 16', 16, 279900, 2799000),
  ('Crecimiento 20', 20, 329900, 3299000),
  ('Empresa 30', 30, 449900, 4499000),
  ('Empresa 50', 50, 690000, 6900000),
  ('Corporativo 100', 100, 1190000, 11900000)
on conflict (trabajadores) do nothing;

-- =============================================================
-- 2. DATOS DEL CLIENTE
-- =============================================================
alter table empresas
  add column if not exists tipo_cliente text not null default 'juridica' check (tipo_cliente in ('juridica', 'natural')),
  add column if not exists acronimo text check (char_length(acronimo) <= 40),
  add column if not exists documento text,                           -- NIT sin DV o cédula, solo dígitos
  add column if not exists dv char(1),
  add column if not exists direccion text,
  add column if not exists departamento text,
  add column if not exists municipio text,
  add column if not exists ubicacion geography(Point, 4326),
  add column if not exists correo_empresa text,
  add column if not exists correo_facturacion text,
  add column if not exists telefono text,
  -- Dos contactos adicionales: [{ "nombre", "cargo", "telefono" }]
  add column if not exists contactos jsonb not null default '[]' check (jsonb_typeof(contactos) = 'array' and jsonb_array_length(contactos) <= 2),
  add column if not exists representante_nombre text,
  add column if not exists representante_cedula text,
  add column if not exists representante_correo text,
  -- Administrador de la plataforma en la empresa (quien la maneja)
  add column if not exists admin_nombre text,
  add column if not exists admin_cedula text,
  add column if not exists admin_cargo text,
  add column if not exists admin_telefono text,
  add column if not exists admin_correo text,
  add column if not exists admin_perfil_id uuid references perfiles(id) on delete set null,
  -- Plan y cobro
  add column if not exists plan_id uuid references planes(id),
  add column if not exists ciclo text not null default 'mensual' check (ciclo in ('mensual', 'anual')),
  add column if not exists precio_mensual integer,                   -- precio pactado: se conserva hasta renovar
  add column if not exists precio_anual integer,
  add column if not exists plan_pendiente_id uuid references planes(id),  -- anual: sube al pagar la diferencia
  add column if not exists plan_pendiente_valor integer,
  add column if not exists plan_pendiente_meses integer,
  add column if not exists plan_proximo_id uuid references planes(id),    -- bajó: se aplica al renovar
  add column if not exists dias_prueba integer not null default 15 check (dias_prueba between 0 and 90),
  add column if not exists dias_adicionales integer not null default 5 check (dias_adicionales between 0 and 60);

-- Empresas que ya existían: el NIT pasa a "documento" y el plan al más cercano
update empresas set documento = regexp_replace(split_part(coalesce(nit, ''), '-', 1), '\D', '', 'g'),
                    dv = nullif(regexp_replace(split_part(coalesce(nit, ''), '-', 2), '\D', '', 'g'), '')
where documento is null and nit is not null;
update empresas e set plan_id = (select id from planes p where p.trabajadores >= e.plan_trabajadores order by p.trabajadores limit 1)
where plan_id is null;

-- Un NIT o una cédula = una sola empresa
create unique index if not exists empresas_documento on empresas (tipo_cliente, documento) where documento is not null;

-- Dígito de verificación del NIT (DIAN)
create or replace function digito_verificacion(p_nit text) returns char(1)
language plpgsql immutable as $$
declare
  pesos integer[] := array[3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  n text := regexp_replace(coalesce(p_nit, ''), '\D', '', 'g');
  suma integer := 0;
  r integer;
begin
  if n = '' then return null; end if;
  for i in 1..length(n) loop
    suma := suma + substr(n, length(n) - i + 1, 1)::integer * pesos[i];
  end loop;
  r := suma % 11;
  return (case when r > 1 then 11 - r else r end)::text;
end $$;

-- Validaciones del cliente y sincronización del plan (trabajadores y precio pactado)
create or replace function validar_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p planes;
begin
  new.documento := nullif(regexp_replace(coalesce(new.documento, ''), '\D', '', 'g'), '');
  if new.tipo_cliente = 'juridica' and new.documento is not null and new.dv is distinct from digito_verificacion(new.documento) then
    raise exception 'dv_invalido: el dígito de verificación del NIT % es %', new.documento, digito_verificacion(new.documento);
  end if;
  if new.tipo_cliente = 'natural' then
    new.dv := null;
    new.representante_nombre := new.nombre;
    new.representante_cedula := new.documento;
    new.representante_correo := coalesce(new.representante_correo, new.correo_empresa);
  end if;
  if new.plan_id is not null and (tg_op = 'INSERT' or new.plan_id is distinct from old.plan_id) then
    select * into p from planes where id = new.plan_id;
    new.plan_trabajadores := p.trabajadores;
    if tg_op = 'INSERT' then
      new.precio_mensual := coalesce(new.precio_mensual, p.valor_mensual);
      new.precio_anual := coalesce(new.precio_anual, p.valor_anual);
    end if;
  end if;
  return new;
end $$;
create trigger trg_validar_empresa before insert or update on empresas
  for each row execute function validar_empresa();

-- =============================================================
-- 3. UNA SOLA PRUEBA POR NIT O CÉDULA (para siempre)
-- =============================================================
-- Queda aunque la empresa se borre
create table pruebas_otorgadas (
  documento text primary key,
  tipo_cliente text not null,
  empresa_id uuid,
  nombre text,
  otorgada_en timestamptz not null default now()
);
alter table pruebas_otorgadas enable row level security;
create policy pruebas_plataforma on pruebas_otorgadas for select using (mi_rol() = 'superadmin');

create or replace function controlar_prueba() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.documento is null or new.dias_prueba = 0 then return new; end if;
  if exists (select 1 from pruebas_otorgadas where documento = new.documento) then
    raise exception 'prueba_repetida: el NIT o la cédula % ya tuvo prueba gratis', new.documento;
  end if;
  insert into pruebas_otorgadas (documento, tipo_cliente, empresa_id, nombre)
  values (new.documento, new.tipo_cliente, new.id, new.nombre);
  return new;
end $$;
create trigger trg_controlar_prueba after insert on empresas
  for each row execute function controlar_prueba();

-- Coincidencias con otras empresas (control de pruebas repetidas). Solo el administrador de la aplicación.
create or replace function buscar_coincidencias(
  p_documento text, p_cedulas text[], p_telefonos text[], p_correos text[],
  p_direccion text, p_municipio text, p_excluir uuid default null)
returns table (empresa_id uuid, nombre text, motivos text[])
language plpgsql stable security definer set search_path = public as $$
declare
  doc text := regexp_replace(coalesce(p_documento, ''), '\D', '', 'g');
  dig text[] := array(select regexp_replace(x, '\D', '', 'g') from unnest(coalesce(p_cedulas, '{}')) x);
  tel text[] := array(select regexp_replace(x, '\D', '', 'g') from unnest(coalesce(p_telefonos, '{}')) x);
  cor text[] := array(select lower(trim(x)) from unnest(coalesce(p_correos, '{}')) x);
  dir text := lower(regexp_replace(coalesce(p_direccion, ''), '[^a-zA-Z0-9]', '', 'g'));
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  return query
  select c.id, c.nombre, c.motivos from (
    select e.id, e.nombre, array_remove(array[
      case when doc <> '' and e.documento = doc then 'mismo NIT o cédula' end,
      case when e.representante_cedula = any(dig) or e.admin_cedula = any(dig) or e.documento = any(dig)
           then 'misma cédula del representante o del administrador' end,
      case when regexp_replace(coalesce(e.telefono, ''), '\D', '', 'g') = any(tel)
             or exists (select 1 from jsonb_array_elements(e.contactos) x
                        where regexp_replace(coalesce(x->>'telefono', ''), '\D', '', 'g') = any(tel))
           then 'mismo teléfono' end,
      case when lower(e.correo_empresa) = any(cor) or lower(e.correo_facturacion) = any(cor)
             or lower(e.representante_correo) = any(cor) or lower(e.admin_correo) = any(cor) then 'mismo correo' end,
      case when dir <> '' and e.municipio = p_municipio
             and lower(regexp_replace(coalesce(e.direccion, ''), '[^a-zA-Z0-9]', '', 'g')) = dir then 'misma dirección' end,
      -- Para una empresa que ya existe: trabajadores con la misma cédula y celulares que ya estuvieron en otra
      case when p_excluir is not null and exists (
             select 1 from trabajadores a join trabajadores b on b.cedula = a.cedula
             where a.empresa_id = p_excluir and b.empresa_id = e.id) then 'trabajadores con la misma cédula' end,
      case when p_excluir is not null and exists (
             select 1 from dispositivos a join dispositivos b on b.id_instalacion = a.id_instalacion
             where a.empresa_id = p_excluir and b.empresa_id = e.id) then 'celulares que ya estuvieron en esa empresa' end
    ], null) as motivos
    from empresas e
    where e.id is distinct from p_excluir
  ) c
  where cardinality(c.motivos) > 0;
end $$;

-- =============================================================
-- 4. ESTADO: PRUEBA, DÍAS ADICIONALES POR CLIENTE (reemplaza el de 0018)
-- =============================================================
create or replace function estado_empresa(p_empresa uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when e.suspendida_manual or not e.activa then 'suspendida'
    when e.pagado_hasta is null then
      case when e.dias_prueba > 0 and hoy <= (e.creada_en at time zone 'America/Bogota')::date + e.dias_prueba - 1
           then 'prueba' else 'suspendida' end
    when hoy > e.pagado_hasta + e.dias_adicionales then 'suspendida'
    when hoy > e.pagado_hasta then 'gracia'
    when hoy >= e.pagado_hasta - 7 then 'por_vencer'
    else 'activa'
  end
  from empresas e, (select (now() at time zone 'America/Bogota')::date as hoy) h
  where e.id = p_empresa
$$;

-- Notificaciones para el administrador de la aplicación
create table notificaciones_plataforma (
  id bigint generated always as identity primary key,
  empresa_id uuid references empresas(id) on delete cascade,
  texto text not null,
  creada_en timestamptz not null default now(),
  leida_en timestamptz
);
alter table notificaciones_plataforma enable row level security;
create policy notif_plataforma on notificaciones_plataforma for all
  using (mi_rol() = 'superadmin') with check (mi_rol() = 'superadmin');

-- Avisos del día (pg_cron, una vez al día): a la empresa (alerta para su administrador) y a la plataforma.
-- Prueba y días adicionales: 3 días antes, el último día y el día de la suspensión. Pago: 7 días antes.
create or replace function avisar_pagos() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer := 0;
  e record;
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  v_fin date;
  v_texto text;
begin
  for e in select * from empresas where activa and not suspendida_manual loop
    v_texto := null;
    if e.pagado_hasta is null then
      v_fin := (e.creada_en at time zone 'America/Bogota')::date + e.dias_prueba - 1;
      v_texto := case v_fin - v_hoy
        when 3 then format('La prueba gratis termina el %s (quedan 3 días).', to_char(v_fin, 'DD/MM/YYYY'))
        when 0 then 'Hoy es el último día de la prueba gratis. Mañana la cuenta se suspende si no se registra el pago.'
        when -1 then 'La prueba gratis terminó y la cuenta se suspendió.'
      end;
    else
      v_fin := e.pagado_hasta + e.dias_adicionales;
      v_texto := case
        when e.pagado_hasta - v_hoy = 7 then format('El plan vence el %s.', to_char(e.pagado_hasta, 'DD/MM/YYYY'))
        when v_hoy > e.pagado_hasta and v_fin - v_hoy = 3 then format('Los días adicionales terminan el %s (quedan 3 días).', to_char(v_fin, 'DD/MM/YYYY'))
        when v_hoy > e.pagado_hasta and v_fin - v_hoy = 0 then 'Hoy es el último día de los días adicionales. Mañana la cuenta se suspende si no se registra el pago.'
        when v_fin - v_hoy = -1 then 'La cuenta se suspendió por falta de pago.'
      end;
    end if;
    if v_texto is not null then
      insert into alertas (empresa_id, tipo, mensaje) values (e.id, 'plan_por_vencer', v_texto);
      insert into notificaciones_plataforma (empresa_id, texto) values (e.id, coalesce(e.acronimo, e.nombre) || ': ' || v_texto);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
-- Programar con pg_cron (ya estaba en 0018):
--   select cron.schedule('avisar-pagos', '0 13 * * *', 'select avisar_pagos()');   -- 8:00 a. m. Colombia
-- El correo al cliente y al administrador de la aplicación lo envía una Edge Function que lee estas tablas.

-- =============================================================
-- 5. PAGOS Y CAMBIOS DE PLAN (solo el administrador de la aplicación)
-- =============================================================
create table pagos_empresa (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  fecha date not null,
  concepto text not null check (concepto in ('mensual', 'anual', 'diferencia')),
  valor integer not null check (valor >= 0),
  pagado_hasta date,
  nota text,
  registrado_por uuid references perfiles(id) default auth.uid(),
  creado_en timestamptz not null default now()
);
create index pagos_empresa_fecha on pagos_empresa (empresa_id, fecha desc);
alter table pagos_empresa enable row level security;
create policy pagos_leer on pagos_empresa for select using (
  mi_rol() = 'superadmin' or (empresa_id = mi_empresa() and mi_rol() = 'admin'));
-- Se registran solo con registrar_pago()

-- Subir o bajar de plan
--  · Subir, mensual o en prueba: se aplica ya; el valor nuevo se cobra desde el siguiente mes (al renovar).
--  · Subir, anual: queda pendiente la diferencia (un solo pago); el plan se activa al registrar ese pago.
--  · Bajar: se aplica en la siguiente renovación.
create or replace function cambiar_plan(p_empresa uuid, p_plan uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  e empresas;
  actual planes;
  nuevo planes;
  v_meses integer;
  v_valor integer;
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  select * into e from empresas where id = p_empresa;
  select * into actual from planes where id = e.plan_id;
  select * into nuevo from planes where id = p_plan;
  if nuevo.id is null or nuevo.id = e.plan_id then return 'sin_cambio'; end if;
  if nuevo.trabajadores < coalesce(actual.trabajadores, 0) then
    update empresas set plan_proximo_id = nuevo.id, plan_pendiente_id = null, plan_pendiente_valor = null
    where id = p_empresa;
    return 'bajar';
  end if;
  if e.ciclo = 'anual' and e.pagado_hasta is not null then
    v_meses := greatest(1, ceil((e.pagado_hasta - (now() at time zone 'America/Bogota')::date) / 30.4));
    v_valor := round(greatest(0, coalesce(nuevo.valor_anual, nuevo.valor_mensual * 10) - coalesce(e.precio_anual, 0))
                     * v_meses / 12.0 / 100) * 100;
    update empresas set plan_pendiente_id = nuevo.id, plan_pendiente_valor = v_valor,
                        plan_pendiente_meses = v_meses, plan_proximo_id = null
    where id = p_empresa;
    return 'pendiente';
  end if;
  update empresas set plan_id = nuevo.id, plan_pendiente_id = null, plan_proximo_id = null where id = p_empresa;
  return 'inmediato';
end $$;

create or replace function registrar_pago(p_empresa uuid, p_concepto text, p_valor integer, p_fecha date,
                                          p_nota text default null) returns date
language plpgsql security definer set search_path = public as $$
declare
  e empresas;
  p planes;
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  v_base date;
  v_hasta date;
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  select * into e from empresas where id = p_empresa for update;
  if p_concepto = 'diferencia' then
    if e.plan_pendiente_id is null then raise exception 'sin_plan_pendiente'; end if;
    update empresas set plan_id = plan_pendiente_id, precio_anual = coalesce(precio_anual, 0) + plan_pendiente_valor,
                        plan_pendiente_id = null, plan_pendiente_valor = null, plan_pendiente_meses = null
    where id = p_empresa;
    v_hasta := e.pagado_hasta;
  else
    v_base := case when e.pagado_hasta is not null and e.pagado_hasta >= v_hoy then e.pagado_hasta + 1 else v_hoy end;
    v_hasta := (v_base + case when p_concepto = 'anual' then interval '12 months' else interval '1 month' end)::date - 1;
    select * into p from planes where id = coalesce(e.plan_proximo_id, e.plan_id);
    -- Renovación: aplica el plan próximo (si bajó) y el precio vigente del plan
    update empresas set pagado_hasta = v_hasta, ciclo = case when p_concepto = 'anual' then 'anual' else 'mensual' end,
                        plan_id = p.id, plan_proximo_id = null,
                        precio_mensual = p.valor_mensual, precio_anual = p.valor_anual
    where id = p_empresa;
  end if;
  insert into pagos_empresa (empresa_id, fecha, concepto, valor, pagado_hasta, nota)
  values (p_empresa, p_fecha, p_concepto, p_valor, v_hasta, p_nota);
  return v_hasta;
end $$;

-- =============================================================
-- 6. DOCUMENTOS DEL CLIENTE (con versiones)
-- =============================================================
create table documentos_empresa (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  clave text not null,                    -- contrato, rut, camara, cedula_rl, cedula u otro-…
  nombre text not null check (char_length(nombre) between 3 and 80),
  vence date,
  creado_en timestamptz not null default now(),
  unique (empresa_id, clave)
);
create table documento_versiones (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references documentos_empresa(id) on delete cascade,
  empresa_id uuid not null references empresas(id) on delete cascade,
  archivo_path text not null,             -- bucket "documentos-clientes": {empresa_id}/{documento_id}/{archivo}
  nombre_archivo text not null,
  tamano_kb integer,
  subido_por uuid references perfiles(id) default auth.uid(),
  subido_en timestamptz not null default now()
);
create index documento_versiones_doc on documento_versiones (documento_id, subido_en);

-- Quién: el administrador de la aplicación o el de esa empresa
create or replace function gestiona_documentos(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select mi_rol() = 'superadmin' or (p_empresa = mi_empresa() and mi_rol() = 'admin')
$$;

alter table documentos_empresa enable row level security;
create policy docs_empresa_leer on documentos_empresa for select using (gestiona_documentos(empresa_id));
create policy docs_empresa_crear on documentos_empresa for insert with check (gestiona_documentos(empresa_id));
create policy docs_empresa_vence on documentos_empresa for update using (mi_rol() = 'superadmin');
create policy docs_empresa_borrar on documentos_empresa for delete using (mi_rol() = 'superadmin');

alter table documento_versiones enable row level security;
create policy versiones_leer on documento_versiones for select using (gestiona_documentos(empresa_id));
create policy versiones_crear on documento_versiones for insert with check (gestiona_documentos(empresa_id));
create policy versiones_borrar on documento_versiones for delete using (mi_rol() = 'superadmin');
-- Nadie edita una versión: se sube una nueva

-- Aviso al administrador de la aplicación cuando el de la empresa sube algo
create or replace function avisar_documento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if mi_rol() is distinct from 'superadmin' then
    insert into notificaciones_plataforma (empresa_id, texto)
    select new.empresa_id, format('%s subió %s (%s).',
             (select concat_ws(' ', nombres, apellidos) from perfiles where id = auth.uid()),
             d.nombre, new.nombre_archivo)
    from documentos_empresa d where d.id = new.documento_id;
  end if;
  return new;
end $$;
create trigger trg_avisar_documento after insert on documento_versiones
  for each row execute function avisar_documento();

-- Archivos: bucket privado (son datos personales: cédulas, RUT…)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos-clientes', 'documentos-clientes', false, 10485760,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp',
              'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;
create policy doc_clientes_leer on storage.objects for select using (
  bucket_id = 'documentos-clientes' and gestiona_documentos((storage.foldername(name))[1]::uuid));
create policy doc_clientes_subir on storage.objects for insert with check (
  bucket_id = 'documentos-clientes' and gestiona_documentos((storage.foldername(name))[1]::uuid));
create policy doc_clientes_borrar on storage.objects for delete using (
  bucket_id = 'documentos-clientes' and mi_rol() = 'superadmin');

-- =============================================================
-- 7. CAMBIO DE ADMINISTRADOR (solicitud con soporte)
-- =============================================================
create table solicitudes_admin (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  creada_en timestamptz not null default now(),
  solicitada_por uuid references perfiles(id) default auth.uid(),
  anterior jsonb not null,               -- administrador al momento de pedir
  nuevo jsonb not null,                  -- { nombre, cedula, cargo, telefono, correo }
  motivo text not null check (char_length(motivo) >= 10),
  soporte_tipo text not null check (soporte_tipo in ('carta', 'correo')),
  soporte_path text not null,            -- archivo en "documentos-clientes": {empresa_id}/solicitudes/…
  correo_remitente text,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  resuelta_por uuid references perfiles(id),
  resuelta_en timestamptz,
  motivo_rechazo text
);
-- Una sola solicitud pendiente por empresa
create unique index solicitudes_admin_pendiente on solicitudes_admin (empresa_id) where estado = 'pendiente';

alter table solicitudes_admin enable row level security;
create policy solicitudes_leer on solicitudes_admin for select using (gestiona_documentos(empresa_id));
create policy solicitudes_crear on solicitudes_admin for insert with check (gestiona_documentos(empresa_id) and estado = 'pendiente');
-- Se resuelven solo con resolver_solicitud_admin()

create or replace function validar_solicitud_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e empresas;
begin
  select * into e from empresas where id = new.empresa_id;
  new.anterior := jsonb_build_object('nombre', e.admin_nombre, 'cedula', e.admin_cedula, 'cargo', e.admin_cargo,
                                     'telefono', e.admin_telefono, 'correo', e.admin_correo);
  if new.soporte_tipo = 'correo' and lower(trim(coalesce(new.correo_remitente, ''))) not in
       (lower(coalesce(e.representante_correo, '')), lower(coalesce(e.correo_empresa, ''))) then
    raise exception 'correo_no_registrado: el correo debe venir del representante legal o de la empresa; si no, adjunte la carta firmada';
  end if;
  if coalesce(new.nuevo->>'nombre', '') = '' or coalesce(new.nuevo->>'cedula', '') = ''
     or coalesce(new.nuevo->>'correo', '') !~ '^\S+@\S+\.\S+$' then
    raise exception 'datos_incompletos: nombre, cédula y correo del nuevo administrador';
  end if;
  insert into notificaciones_plataforma (empresa_id, texto)
  values (new.empresa_id, format('Nueva solicitud de cambio de administrador: %s → %s.', e.admin_nombre, new.nuevo->>'nombre'));
  return new;
end $$;
create trigger trg_validar_solicitud_admin before insert on solicitudes_admin
  for each row execute function validar_solicitud_admin();

-- Aprobar o rechazar. Al aprobar: el anterior pierde el acceso en ese momento y queda el historial.
-- La invitación al nuevo la envía la Edge Function "invitar-administrador" (crea su usuario con rol admin
-- y guarda empresas.admin_perfil_id).
create table administradores_historial (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references empresas(id) on delete cascade,
  administrador jsonb not null,
  desde timestamptz,
  hasta timestamptz not null default now(),
  solicitud_id uuid references solicitudes_admin(id)
);
alter table administradores_historial enable row level security;
create policy admin_historial_leer on administradores_historial for select using (gestiona_documentos(empresa_id));

create or replace function resolver_solicitud_admin(p_solicitud uuid, p_aprobar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  s solicitudes_admin;
  e empresas;
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  select * into s from solicitudes_admin where id = p_solicitud for update;
  if s.estado <> 'pendiente' then raise exception 'ya_resuelta'; end if;
  if not p_aprobar and coalesce(trim(p_motivo), '') = '' then raise exception 'falta_motivo'; end if;
  update solicitudes_admin set estado = case when p_aprobar then 'aprobada' else 'rechazada' end,
         resuelta_por = auth.uid(), resuelta_en = now(), motivo_rechazo = case when p_aprobar then null else p_motivo end
  where id = p_solicitud;
  if p_aprobar then
    select * into e from empresas where id = s.empresa_id;
    insert into administradores_historial (empresa_id, administrador, solicitud_id)
    values (s.empresa_id, s.anterior, s.id);
    if e.admin_perfil_id is not null then
      update perfiles set activo = false where id = e.admin_perfil_id;   -- pierde el acceso ya
    end if;
    update empresas set admin_nombre = s.nuevo->>'nombre', admin_cedula = s.nuevo->>'cedula',
                        admin_cargo = s.nuevo->>'cargo', admin_telefono = s.nuevo->>'telefono',
                        admin_correo = s.nuevo->>'correo', admin_perfil_id = null
    where id = s.empresa_id;
  end if;
  perform registrar_bitacora(s.empresa_id,
    case when p_aprobar then 'Aprobó el cambio de administrador' else 'Rechazó el cambio de administrador' end,
    coalesce(p_motivo, s.motivo), s.anterior, case when p_aprobar then s.nuevo else s.anterior end);
end $$;

-- =============================================================
-- 8. GASTOS DE LA PLATAFORMA Y RESULTADOS (solo el administrador de la aplicación)
-- =============================================================
create table gastos_plataforma (
  id uuid primary key default gen_random_uuid(),
  concepto text not null,
  proveedor text,
  valor numeric(14, 2) not null check (valor >= 0),
  moneda text not null default 'COP' check (moneda in ('COP', 'USD')),
  trm numeric(10, 2) check (moneda = 'COP' or trm > 0),
  frecuencia text not null check (frecuencia in ('mensual', 'anual', 'unica')),
  fecha date not null,
  nota text,
  creado_en timestamptz not null default now()
);
alter table gastos_plataforma enable row level security;
create policy gastos_plataforma_todo on gastos_plataforma for all
  using (mi_rol() = 'superadmin') with check (mi_rol() = 'superadmin');

-- Ingresos, gastos y lo que queda por mes (los gastos anuales se reparten en 12 meses)
create or replace function resultados_plataforma(p_meses integer default 6)
returns table (mes date, ingresos bigint, gastos bigint, queda bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  return query
  select r.mes, r.ingresos, r.gastos, r.ingresos - r.gastos from (
  with meses as (
    select generate_series(date_trunc('month', now() at time zone 'America/Bogota') - make_interval(months => p_meses - 1),
                           date_trunc('month', now() at time zone 'America/Bogota'), interval '1 month')::date as mes
  )
  select m.mes as mes,
         coalesce((select sum(valor) from pagos_empresa where date_trunc('month', fecha) = m.mes), 0)::bigint as ingresos,
         round(coalesce((select sum(
           case g.frecuencia
             when 'mensual' then case when date_trunc('month', g.fecha) <= m.mes then 1 else 0 end
             when 'anual' then case when date_trunc('month', g.fecha) <= m.mes
                                     and m.mes < date_trunc('month', g.fecha) + interval '12 months' then 1.0 / 12 else 0 end
             else case when date_trunc('month', g.fecha) = m.mes then 1 else 0 end
           end * g.valor * case when g.moneda = 'USD' then g.trm else 1 end)
           from gastos_plataforma g), 0))::bigint as gastos
  from meses m) r;
end $$;

-- =============================================================
-- 9. LOGO: solo el administrador de la aplicación (sale de Configuración)
-- =============================================================
drop policy if exists logos_subir on storage.objects;
drop policy if exists logos_cambiar on storage.objects;
drop policy if exists logos_quitar on storage.objects;
create policy logos_subir on storage.objects for insert with check (bucket_id = 'logos' and mi_rol() = 'superadmin');
create policy logos_cambiar on storage.objects for update using (bucket_id = 'logos' and mi_rol() = 'superadmin');
create policy logos_quitar on storage.objects for delete using (bucket_id = 'logos' and mi_rol() = 'superadmin');

drop function if exists guardar_logo_empresa(text);
create or replace function guardar_logo_empresa(p_empresa uuid, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  update empresas set logo_url = p_url where id = p_empresa;
end $$;

-- El permiso ya no existe (se quita de perfiles y plantillas por la cascada)
delete from permisos_catalogo where clave = 'web.empresa.logo';

-- =============================================================
-- 10. BITÁCORA de las tablas nuevas (trigger genérico de 0018)
-- =============================================================
do $$
declare t text;
begin
  foreach t in array array['planes', 'pagos_empresa', 'documentos_empresa', 'documento_versiones',
                           'solicitudes_admin', 'gastos_plataforma'] loop
    execute format('create trigger %I after insert or update or delete on %I for each row execute function auditar()',
                   'trg_bitacora_' || t, t);
  end loop;
end $$;
