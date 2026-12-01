-- =============================================================
-- MiRuta · 0018 · Cimientos (decisiones del 26 de noviembre de 2026, docs/definicion.md)
--   1. Perfiles por empresa: cada empresa crea sus perfiles y enciende sus permisos; cada persona tiene UN perfil.
--      Plantillas iniciales: SG-SST y Trabajador. El administrador de la empresa siempre tiene todo.
--   2. Empresas y planes: todos los planes tienen todas las funciones; solo cambia el número de trabajadores
--      activos. Pago manual ("pagado hasta"): aviso 7 días antes, 5 días de gracia y luego suspensión
--      (la web queda solo para consultar, la app no registra, los datos no se borran).
--   3. Bitácora: quién, cuándo, qué, antes → después. No se puede borrar ni editar. Se guarda 5 años.
--   4. Sin señal: el reporte se puede hacer sin conexión dentro de su hora y se envía después
--      ("Reportó (sin conexión)"). Mientras no llega: "Pendiente – sin conexión". Plazo configurable por empresa;
--      si llega después: "Llegó fuera de plazo" (un perfil autorizado lo puede aceptar).
-- Requiere 0001 a 0017.
-- =============================================================

-- Valores nuevos de los tipos (se usan como texto en las funciones SQL de este archivo, porque un valor nuevo
-- de un enum no se puede usar en la misma transacción en que se crea)
alter type estado_reporte add value if not exists 'pendiente';
alter type estado_reporte add value if not exists 'sin_conexion';
alter type estado_reporte add value if not exists 'fuera_de_plazo';
alter type tipo_alerta add value if not exists 'sin_conexion';
alter type tipo_alerta add value if not exists 'plan_por_vencer';

-- =============================================================
-- 1. PERFILES POR EMPRESA
-- =============================================================

-- Plantillas de la aplicación (se copian a cada empresa nueva; la empresa luego las cambia como quiera)
create table plantillas_perfil (
  id text primary key,
  nombre text not null,
  descripcion text
);
create table plantilla_permisos (
  plantilla_id text not null references plantillas_perfil(id) on delete cascade,
  permiso text not null references permisos_catalogo(clave) on delete cascade,
  primary key (plantilla_id, permiso)
);

-- Perfiles de cada empresa
create table perfiles_empresa (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 2 and 60),
  descripcion text check (char_length(descripcion) <= 200),
  plantilla_id text references plantillas_perfil(id),   -- de qué plantilla viene (solo informativo)
  creado_en timestamptz not null default now(),
  unique (empresa_id, nombre)
);
create table perfil_permisos (
  perfil_id uuid not null references perfiles_empresa(id) on delete cascade,
  permiso text not null references permisos_catalogo(clave) on delete cascade,
  primary key (perfil_id, permiso)
);

-- Un solo perfil por persona. El administrador de la empresa y el de la aplicación no necesitan perfil.
-- No se puede borrar un perfil que tenga personas (on delete restrict).
alter table perfiles add column if not exists perfil_id uuid references perfiles_empresa(id) on delete restrict;
create index if not exists perfiles_perfil on perfiles (perfil_id);

-- ---------- Permisos nuevos del catálogo ----------
insert into permisos_catalogo (clave, grupo, descripcion) values
  ('web.perfiles.gestionar', 'Web: administración', 'Crear perfiles, encender sus permisos y asignarlos a las personas'),
  ('web.bitacora.ver', 'Web: administración', 'Consultar la bitácora de cambios de la empresa'),
  ('web.reportes.aceptarFueraPlazo', 'Web: reportes', 'Aceptar reportes que llegaron fuera de plazo (hechos sin señal)'),
  ('web.alertas.sinConexion', 'Web: alertas', 'Recibir la alerta de celular sin conexión')
on conflict (clave) do nothing;

-- ---------- Plantillas iniciales ----------
insert into plantillas_perfil (id, nombre, descripcion) values
  ('sgsst', 'SG-SST', 'Seguridad y salud en el trabajo: salud, incidentes, pausas y ausentismo'),
  ('trabajador', 'Trabajador', 'Usa la app en el celular: jornada, reportes, visitas, pausas e historial')
on conflict (id) do nothing;

insert into plantilla_permisos (plantilla_id, permiso)
select 'sgsst', clave from permisos_catalogo
where clave in ('web.salud.verRespuestas', 'web.preoperacional.ver', 'web.pausas.ver', 'web.incidentes.ver',
                'web.gps.apagar', 'web.ausentismo.ver', 'web.notificaciones.ver', 'web.ingresos.ver',
                'web.pausas.configurar', 'web.actividades.autorizar', 'web.alertas.llegadaTarde',
                'web.alertas.bateriaBaja')
on conflict do nothing;
-- Trabajador: todos los permisos de la app (los que no empiezan por "web.")
insert into plantilla_permisos (plantilla_id, permiso)
select 'trabajador', clave from permisos_catalogo where clave not like 'web.%'
on conflict do nothing;

-- Copia las plantillas a una empresa (al crearla)
create or replace function copiar_plantillas(p_empresa uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  pl plantillas_perfil;
  v_perfil uuid;
begin
  for pl in select * from plantillas_perfil loop
    insert into perfiles_empresa (empresa_id, nombre, descripcion, plantilla_id)
    values (p_empresa, pl.nombre, pl.descripcion, pl.id)
    on conflict (empresa_id, nombre) do nothing
    returning id into v_perfil;
    if v_perfil is not null then
      insert into perfil_permisos (perfil_id, permiso)
      select v_perfil, permiso from plantilla_permisos where plantilla_id = pl.id;
    end if;
  end loop;
end $$;

-- Reemplaza el trigger de 0012 (permisos por rol) por la copia de plantillas
drop trigger if exists trg_permisos_iniciales on empresas;
create or replace function perfiles_iniciales() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform copiar_plantillas(new.id);
  return new;
end $$;
create trigger trg_perfiles_iniciales after insert on empresas
  for each row execute function perfiles_iniciales();

-- ---------- Empresas que ya existían ----------
-- Se crean las plantillas y, para no perder lo que ya habían configurado, cada rol con permisos (0012) pasa a
-- ser un perfil con esos mismos permisos: "Trabajador" toma los del rol trabajador; los demás roles
-- (supervisor, SST) quedan como perfiles con su nombre. Cada persona queda con el perfil de su rol.
do $$
declare
  e record;
  r record;
  v_perfil uuid;
begin
  for e in select id from empresas loop
    perform copiar_plantillas(e.id);
    for r in select distinct rol from permisos_rol where empresa_id = e.id and rol not in ('admin', 'superadmin') loop
      if r.rol = 'trabajador' then
        select id into v_perfil from perfiles_empresa where empresa_id = e.id and plantilla_id = 'trabajador';
        delete from perfil_permisos where perfil_id = v_perfil;
      else
        insert into perfiles_empresa (empresa_id, nombre, descripcion)
        values (e.id, initcap(r.rol::text), 'Creado a partir de los permisos del rol ' || r.rol::text)
        on conflict (empresa_id, nombre) do update set nombre = excluded.nombre
        returning id into v_perfil;
      end if;
      insert into perfil_permisos (perfil_id, permiso)
      select v_perfil, permiso from permisos_rol where empresa_id = e.id and rol = r.rol and activo
      on conflict do nothing;
      update perfiles set perfil_id = v_perfil
      where empresa_id = e.id and rol = r.rol and perfil_id is null;
    end loop;
    -- SST sin permisos configurados antes: toma la plantilla SG-SST
    update perfiles set perfil_id = (select id from perfiles_empresa where empresa_id = e.id and plantilla_id = 'sgsst')
    where empresa_id = e.id and rol::text = 'sst' and perfil_id is null;
    -- Trabajadores sin perfil: plantilla Trabajador
    update perfiles set perfil_id = (select id from perfiles_empresa where empresa_id = e.id and plantilla_id = 'trabajador')
    where empresa_id = e.id and rol = 'trabajador' and perfil_id is null;
  end loop;
end $$;

comment on table permisos_rol is 'Obsoleta desde 0018 (ahora: perfiles_empresa y perfil_permisos). Se conserva como historia.';

-- ---------- Permisos del usuario actual (reemplazan los de 0012 y 0014) ----------
create or replace function mi_perfil() returns uuid
language sql stable security definer set search_path = public as $$
  select perfil_id from perfiles where id = auth.uid()
$$;

-- El administrador de la aplicación y el de la empresa tienen todo; los demás, lo que tenga su perfil
create or replace function tiene_permiso(p_clave text) returns boolean
language sql stable security definer set search_path = public as $$
  select mi_rol() in ('superadmin', 'admin')
      or exists (select 1 from perfil_permisos where perfil_id = mi_perfil() and permiso = p_clave)
$$;

create or replace function mis_permisos() returns setof text
language sql stable security definer set search_path = public as $$
  select clave from permisos_catalogo where mi_rol() in ('superadmin', 'admin')
  union
  select permiso from perfil_permisos where perfil_id = mi_perfil()
$$;

-- ¿Puede administrar perfiles de esta empresa?
create or replace function gestiona_perfiles(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select mi_rol() = 'superadmin'
      or (p_empresa = mi_empresa() and (mi_rol() = 'admin' or tiene_permiso('web.perfiles.gestionar')))
$$;

alter table plantillas_perfil enable row level security;
alter table plantilla_permisos enable row level security;
create policy plantillas_leer on plantillas_perfil for select using (auth.uid() is not null);
create policy plantilla_permisos_leer on plantilla_permisos for select using (auth.uid() is not null);
create policy plantillas_plataforma on plantillas_perfil for all using (mi_rol() = 'superadmin') with check (mi_rol() = 'superadmin');
create policy plantilla_permisos_plataforma on plantilla_permisos for all using (mi_rol() = 'superadmin') with check (mi_rol() = 'superadmin');

alter table perfiles_empresa enable row level security;
create policy perfiles_empresa_leer on perfiles_empresa for select using (mi_rol() = 'superadmin' or empresa_id = mi_empresa());
create policy perfiles_empresa_gestionar on perfiles_empresa for all
  using (gestiona_perfiles(empresa_id)) with check (gestiona_perfiles(empresa_id));

alter table perfil_permisos enable row level security;
create policy perfil_permisos_leer on perfil_permisos for select using (
  exists (select 1 from perfiles_empresa p where p.id = perfil_id and (mi_rol() = 'superadmin' or p.empresa_id = mi_empresa())));
create policy perfil_permisos_gestionar on perfil_permisos for all
  using (exists (select 1 from perfiles_empresa p where p.id = perfil_id and gestiona_perfiles(p.empresa_id)))
  with check (exists (select 1 from perfiles_empresa p where p.id = perfil_id and gestiona_perfiles(p.empresa_id)));

-- Asignar un perfil a una persona (uno solo: el nuevo reemplaza al anterior)
create or replace function asignar_perfil(p_persona uuid, p_perfil uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_empresa uuid;
begin
  select empresa_id into v_empresa from perfiles where id = p_persona;
  if not gestiona_perfiles(v_empresa) then raise exception 'sin_permiso'; end if;
  if p_perfil is not null and not exists (select 1 from perfiles_empresa where id = p_perfil and empresa_id = v_empresa) then
    raise exception 'perfil_de_otra_empresa';
  end if;
  update perfiles set perfil_id = p_perfil where id = p_persona;
end $$;

-- =============================================================
-- 2. EMPRESAS Y PLANES
-- =============================================================
alter table empresas
  add column if not exists plan_trabajadores integer not null default 5 check (plan_trabajadores between 1 and 10000),
  add column if not exists pagado_hasta date,
  add column if not exists suspendida_manual boolean not null default false,
  add column if not exists contacto_nombre text,
  add column if not exists contacto_correo text,
  add column if not exists contacto_telefono text;

create or replace function dias_gracia() returns integer language sql immutable as $$ select 5 $$;
create or replace function dias_aviso_pago() returns integer language sql immutable as $$ select 7 $$;

-- activa | por_vencer | gracia | suspendida (igual que estadoEmpresa() en la web)
create or replace function estado_empresa(p_empresa uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when e.suspendida_manual or not e.activa then 'suspendida'
    when e.pagado_hasta is null then 'activa'
    when hoy > e.pagado_hasta + dias_gracia() then 'suspendida'
    when hoy > e.pagado_hasta then 'gracia'
    when hoy >= e.pagado_hasta - dias_aviso_pago() then 'por_vencer'
    else 'activa'
  end
  from empresas e, (select (now() at time zone 'America/Bogota')::date as hoy) h
  where e.id = p_empresa
$$;

create or replace function empresa_operativa(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(estado_empresa(p_empresa) <> 'suspendida', true)
$$;

-- Solo el administrador de la aplicación cambia el plan, el pago y la suspensión
create or replace function proteger_plan_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if mi_rol() is distinct from 'superadmin' and auth.uid() is not null and (
       new.plan_trabajadores is distinct from old.plan_trabajadores
    or new.pagado_hasta is distinct from old.pagado_hasta
    or new.suspendida_manual is distinct from old.suspendida_manual
    or new.activa is distinct from old.activa) then
    raise exception 'sin_permiso: solo el administrador de la aplicación cambia el plan y los pagos';
  end if;
  return new;
end $$;
create trigger trg_proteger_plan before update on empresas
  for each row execute function proteger_plan_empresa();

-- Solo el administrador de la aplicación crea empresas (el registro propio llegará después)
create policy empresas_crear_plataforma on empresas for insert with check (mi_rol() = 'superadmin');

-- Límite del plan: trabajadores activos = con celular vinculado
create or replace function validar_cupo_plan() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_plan integer;
  v_activos integer;
begin
  if not new.activo then return new; end if;
  -- Cambiar de celular al mismo trabajador no ocupa un cupo nuevo
  if exists (select 1 from dispositivos where trabajador_id = new.trabajador_id and activo and id <> new.id) then
    return new;
  end if;
  select plan_trabajadores into v_plan from empresas where id = new.empresa_id;
  select count(distinct trabajador_id) into v_activos from dispositivos
  where empresa_id = new.empresa_id and activo and id <> new.id;
  if v_activos >= v_plan then
    raise exception 'plan_completo: la empresa ya tiene % de % trabajadores activos', v_activos, v_plan;
  end if;
  return new;
end $$;
create trigger trg_cupo_plan before insert or update of activo on dispositivos
  for each row execute function validar_cupo_plan();

-- Empresa suspendida: nadie escribe (la web solo consulta y la app no registra). Los datos no se borran.
-- Se agregan políticas RESTRICTIVAS de escritura a todas las tablas con empresa_id.
do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_name = c.table_name and tb.table_schema = c.table_schema
    where c.table_schema = 'public' and c.column_name = 'empresa_id' and tb.table_type = 'BASE TABLE'
      and c.table_name not in ('bitacora')
  loop
    execute format('alter table %I enable row level security', t);
    execute format($p$create policy %I on %I as restrictive for insert with check (mi_rol() = 'superadmin' or empresa_operativa(empresa_id))$p$, t || '_suspendida_ins', t);
    execute format($p$create policy %I on %I as restrictive for update using (mi_rol() = 'superadmin' or empresa_operativa(empresa_id))$p$, t || '_suspendida_upd', t);
    execute format($p$create policy %I on %I as restrictive for delete using (mi_rol() = 'superadmin' or empresa_operativa(empresa_id))$p$, t || '_suspendida_del', t);
  end loop;
end $$;

-- Aviso de pago al administrador de la empresa: 7 días antes y durante la gracia (una vez al día)
create or replace function avisar_pagos() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer := 0;
  e record;
begin
  for e in select id, pagado_hasta, estado_empresa(id) as estado from empresas
           where estado_empresa(id) in ('por_vencer', 'gracia') loop
    insert into alertas (empresa_id, tipo, mensaje)
    values (e.id, 'plan_por_vencer',
      case when e.estado = 'gracia'
           then format('El plan venció el %s. La cuenta se suspende el %s si no se registra el pago.',
                       to_char(e.pagado_hasta, 'DD/MM/YYYY'), to_char(e.pagado_hasta + dias_gracia(), 'DD/MM/YYYY'))
           else format('El plan vence el %s.', to_char(e.pagado_hasta, 'DD/MM/YYYY')) end);
    n := n + 1;
  end loop;
  return n;
end $$;
-- Programar con pg_cron:
--   select cron.schedule('avisar-pagos', '0 13 * * *', 'select avisar_pagos()');   -- 8:00 a. m. Colombia

-- =============================================================
-- 3. BITÁCORA
-- =============================================================
create table bitacora (
  id bigint generated always as identity primary key,
  empresa_id uuid references empresas(id) on delete set null,
  quien uuid references perfiles(id) on delete set null,
  quien_nombre text,                 -- se guarda el nombre: si la persona se elimina, el registro sigue diciendo quién
  perfil text,                       -- perfil o rol que tenía en ese momento
  accion text not null,              -- "Cambió la configuración", "Entró a la empresa", "Aceptó un reporte"…
  tabla text,
  registro_id text,
  detalle text,
  antes jsonb,
  despues jsonb,
  creado_en timestamptz not null default now()
);
create index bitacora_empresa_fecha on bitacora (empresa_id, creado_en desc);

alter table bitacora enable row level security;
-- La ven: el administrador de la aplicación, el de la empresa y los perfiles con web.bitacora.ver.
-- Nadie inserta, edita ni borra directamente: solo los triggers y registrar_bitacora().
create policy bitacora_leer on bitacora for select using (
  mi_rol() = 'superadmin' or (empresa_id = mi_empresa() and tiene_permiso('web.bitacora.ver')));

-- Ni siquiera el dueño de la base de datos la edita: solo la limpieza de 5 años puede borrar
create or replace function bitacora_inmutable() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and current_setting('miruta.purga_bitacora', true) = 'si' then
    return old;
  end if;
  raise exception 'bitacora_inmutable: la bitácora no se puede editar ni borrar';
end $$;
create trigger trg_bitacora_inmutable before update or delete on bitacora
  for each row execute function bitacora_inmutable();

create or replace function nombre_actual() returns table (nombre text, perfil text)
language sql stable security definer set search_path = public as $$
  select concat_ws(' ', p.nombres, p.apellidos),
         case p.rol when 'superadmin' then 'Administrador de la aplicación'
                    when 'admin' then 'Administrador de la empresa'
                    else coalesce(pe.nombre, initcap(p.rol::text)) end
  from perfiles p left join perfiles_empresa pe on pe.id = p.perfil_id
  where p.id = auth.uid()
$$;

-- Acciones que no son un cambio en una tabla (p. ej., el administrador de la aplicación entra a una empresa)
create or replace function registrar_bitacora(p_empresa uuid, p_accion text, p_detalle text default null,
                                              p_antes jsonb default null, p_despues jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v record;
begin
  if mi_rol() is distinct from 'superadmin' and p_empresa is distinct from mi_empresa() then
    raise exception 'sin_permiso';
  end if;
  select * into v from nombre_actual();
  insert into bitacora (empresa_id, quien, quien_nombre, perfil, accion, detalle, antes, despues)
  values (p_empresa, auth.uid(), v.nombre, v.perfil, p_accion, p_detalle, p_antes, p_despues);
end $$;

-- Trigger genérico: guarda solo los campos que cambiaron (antes → después)
create or replace function auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_viejo jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_nuevo jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_antes jsonb;
  v_despues jsonb;
  v_empresa uuid;
  v_quien record;
  k text;
begin
  if tg_op = 'UPDATE' then
    v_antes := '{}'; v_despues := '{}';
    for k in select jsonb_object_keys(v_nuevo) loop
      if k not in ('actualizado_en', 'actualizado_por', 'ultimo_contacto')
         and (v_viejo -> k) is distinct from (v_nuevo -> k) then
        v_antes := v_antes || jsonb_build_object(k, v_viejo -> k);
        v_despues := v_despues || jsonb_build_object(k, v_nuevo -> k);
      end if;
    end loop;
    if v_despues = '{}' then return new; end if;   -- nada que registrar
  else
    v_antes := v_viejo; v_despues := v_nuevo;
  end if;

  v_empresa := coalesce((coalesce(v_nuevo, v_viejo) ->> 'empresa_id')::uuid,
                        case when tg_table_name = 'empresas' then (coalesce(v_nuevo, v_viejo) ->> 'id')::uuid end);
  if v_empresa is null and tg_table_name = 'perfil_permisos' then
    select empresa_id into v_empresa from perfiles_empresa
    where id = (coalesce(v_nuevo, v_viejo) ->> 'perfil_id')::uuid;
  end if;

  select * into v_quien from nombre_actual();
  insert into bitacora (empresa_id, quien, quien_nombre, perfil, accion, tabla, registro_id, antes, despues)
  values (v_empresa, auth.uid(), coalesce(v_quien.nombre, 'Sistema'), v_quien.perfil,
          case tg_op when 'INSERT' then 'Creó' when 'UPDATE' then 'Cambió' else 'Eliminó' end || ' · ' || tg_table_name,
          tg_table_name, coalesce(v_nuevo, v_viejo) ->> 'id', v_antes, v_despues);
  return coalesce(new, old);
end $$;

-- Tablas de configuración y administración que quedan en la bitácora
do $$
declare t text;
begin
  foreach t in array array[
    'empresas', 'configuracion_empresa', 'perfiles_empresa', 'perfil_permisos', 'horarios', 'geocercas',
    'grupos', 'tipos_pausa', 'actividades_autorizadas', 'franjas_excluidas', 'preguntas_salud',
    'items_preoperacional', 'dispositivos', 'vehiculos', 'programaciones'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('create trigger %I after insert or update or delete on %I for each row execute function auditar()',
                     'trg_bitacora_' || t, t);
    end if;
  end loop;
end $$;
-- Personas: solo los cambios de perfil, rol, grupo o estado (no cada dato personal)
create trigger trg_bitacora_perfiles after update of perfil_id, rol, grupo_id on perfiles
  for each row execute function auditar();

-- Se guarda 5 años
create or replace function limpiar_bitacora() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  perform set_config('miruta.purga_bitacora', 'si', true);
  delete from bitacora where creado_en < now() - interval '5 years';
  get diagnostics n = row_count;
  return n;
end $$;
-- Programar con pg_cron:
--   select cron.schedule('limpiar-bitacora', '30 8 1 * *', 'select limpiar_bitacora()');   -- cada mes

-- =============================================================
-- 4. SIN SEÑAL
-- =============================================================
alter table configuracion_empresa
  add column if not exists plazo_sin_conexion text not null default 'mismo_dia'
    check (plazo_sin_conexion in ('mismo_dia', '24', '48', '72')),
  add column if not exists alerta_sin_conexion_min integer not null default 60
    check (alerta_sin_conexion_min between 15 and 240);

alter table reportes_actividad
  add column if not exists creado_en timestamptz,                -- hora en que lo hizo (sin señal; la estima la app)
  add column if not exists enviado_sin_conexion boolean not null default false,
  add column if not exists clave_local text,                     -- clave única de la cola del celular
  add column if not exists cierre_ventana timestamptz,           -- para "Pendiente – sin conexión"
  add column if not exists aceptado_por uuid references perfiles(id),
  add column if not exists aceptado_en timestamptz;
-- Si el celular reenvía el mismo reporte (se cortó la señal a mitad), no se duplica
create unique index if not exists reportes_clave_local on reportes_actividad (trabajador_id, clave_local)
  where clave_local is not null;

-- Último contacto del celular con el servidor (para "Pendiente" y la alerta de sin conexión)
alter table dispositivos add column if not exists ultimo_contacto timestamptz;

create or replace function registrar_contacto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update dispositivos set ultimo_contacto = now()
  where trabajador_id = new.trabajador_id and activo
    and (ultimo_contacto is null or ultimo_contacto < now() - interval '30 seconds');
  return new;
end $$;
create trigger trg_contacto_puntos after insert on puntos_gps
  for each row execute function registrar_contacto();
create trigger trg_contacto_reportes after insert on reportes_actividad
  for each row when (new.estado::text not in ('no_reporto', 'en_pausa', 'pendiente'))
  execute function registrar_contacto();

-- La app lo llama al abrir y cada pocos minutos aunque no haya GPS (latido)
create or replace function latido() returns void
language sql security definer set search_path = public as $$
  update dispositivos set ultimo_contacto = now() where trabajador_id = auth.uid() and activo
$$;

-- Hasta cuándo puede llegar un reporte hecho sin señal
create or replace function limite_sin_conexion(p_empresa uuid, p_hecho timestamptz) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case coalesce(c.plazo_sin_conexion, 'mismo_dia')
           when 'mismo_dia' then (((p_hecho at time zone 'America/Bogota')::date + 1)::timestamp at time zone 'America/Bogota')
           else p_hecho + make_interval(hours => c.plazo_sin_conexion::integer)
         end
  from (select 1) x left join configuracion_empresa c on c.empresa_id = p_empresa
$$;

-- ¿Un reporte cuenta como recibido para la eficiencia?
create or replace function reporte_cuenta(p_estado text, p_aceptado uuid) returns boolean
language sql immutable as $$
  select p_estado in ('a_tiempo', 'sin_conexion') or (p_estado = 'fuera_de_plazo' and p_aceptado is not null)
$$;

-- Validación del reporte (reemplaza la de 0016). Igual que antes, pero un reporte hecho sin señal (creado_en)
-- se valida con la hora en que se hizo, no con la de llegada. Si ya había una fila "Pendiente" o "No reportó"
-- para esa hora, el reporte que llega la reemplaza.
create or replace function validar_reporte_en_su_hora() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_sesion horas_extra;
  v_dia date := (new.franja_inicio at time zone 'America/Bogota')::date;
  v_horario record;
  v_cierre timestamptz;
  v_ext interval;
  v_momento timestamptz := now();   -- hora con la que se valida la ventana
begin
  if new.estado::text in ('no_reporto', 'en_pausa', 'pendiente') then
    return new;   -- las crea el propio servidor
  end if;
  if new.franja_fin - new.franja_inicio <> interval '1 hour' then
    raise exception 'franja_invalida';
  end if;

  if new.creado_en is not null then
    -- Hecho sin señal: no puede ser del futuro ni anterior a la franja.
    -- Nota: la app calcula creado_en con la hora oficial de su última sincronización; con la versión instalable
    -- (development build) usará el reloj interno del celular, que el trabajador no puede cambiar.
    if new.creado_en > now() + interval '2 minutes' then raise exception 'hora_invalida'; end if;
    v_momento := new.creado_en;
    -- Reemplaza la fila provisional de esa hora
    delete from reportes_actividad
    where trabajador_id = new.trabajador_id and franja_inicio = new.franja_inicio
      and estado::text in ('pendiente', 'no_reporto');
  elsif exists (select 1 from pausas where trabajador_id = new.trabajador_id and fin is null
                and coalesce(fin_previsto, now() + interval '1 second') > now()) then
    raise exception 'en_pausa: podrás enviar el reporte cuando termine la pausa';
  end if;

  if new.horas_extra_id is null then
    if date_trunc('hour', new.franja_inicio) <> new.franja_inicio then raise exception 'franja_invalida'; end if;
    select * into v_horario from horario_del_dia(new.trabajador_id, v_dia);
    if not found then
      raise exception 'jornada_finalizada: ese día no tienes jornada programada';
    end if;
    if new.franja_inicio < v_horario.inicio or new.franja_fin > v_horario.fin then
      raise exception 'jornada_finalizada: la hora % – % está fuera de tu horario',
        to_char(new.franja_inicio at time zone 'America/Bogota', 'HH24:MI'),
        to_char(new.franja_fin at time zone 'America/Bogota', 'HH24:MI');
    end if;
    v_cierre := case when new.franja_fin = v_horario.fin
                     then v_horario.fin + margen_cierre_reporte(new.empresa_id)
                     else new.franja_fin end;
  else
    select * into v_sesion from horas_extra where id = new.horas_extra_id and trabajador_id = new.trabajador_id
      and (fin is null or new.creado_en is not null);
    if not found then raise exception 'sesion_horas_extra_invalida: las horas extras ya terminaron'; end if;
    if extract(epoch from (new.franja_inicio - v_sesion.inicio))::bigint % 3600 <> 0 or new.franja_inicio < v_sesion.inicio then
      raise exception 'franja_invalida';
    end if;
    v_cierre := new.franja_fin;
  end if;

  if ventana_en_pausa(new.trabajador_id, new.franja_inicio, new.franja_fin) then
    raise exception 'en_pausa: toda esta hora estuviste en pausa, no necesita reporte';
  end if;
  v_ext := extension_pausas(new.trabajador_id, new.franja_inicio, new.franja_fin);
  v_cierre := v_cierre + v_ext;

  if v_momento < new.franja_inicio or v_momento >= v_cierre then
    raise exception 'fuera_de_horario: la hora % – % ya cerró (podía hacerse hasta las %)',
      to_char(new.franja_inicio at time zone 'America/Bogota', 'HH24:MI'),
      to_char(new.franja_fin at time zone 'America/Bogota', 'HH24:MI'),
      to_char(v_cierre at time zone 'America/Bogota', 'HH24:MI');
  end if;

  if new.creado_en is null then
    new.estado := 'a_tiempo';
    new.enviado_en := now();
  else
    new.enviado_sin_conexion := true;
    new.enviado_en := new.creado_en;
    new.estado := (case when now() > limite_sin_conexion(new.empresa_id, new.creado_en)
                        then 'fuera_de_plazo' else 'sin_conexion' end)::estado_reporte;
  end if;
  new.recibido_en := now();
  new.aceptado_por := null;
  new.aceptado_en := null;
  new.extension_min := round(extract(epoch from v_ext) / 60);
  new.extension_texto := case when v_ext > interval '0'
                              then texto_extension(new.trabajador_id, new.franja_inicio, new.franja_fin) end;
  return new;
end $$;

-- "No reportó" (reemplaza la de 0016): si al cerrar la ventana el celular no ha tenido contacto, la hora queda
-- "Pendiente – sin conexión" (sin alerta) esperando a que llegue el reporte guardado.
create or replace function marcar_no_reporto() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer := 0;
  f record;
  v_hoy date := (now() at time zone 'America/Bogota')::date;
  v_contacto timestamptz;
begin
  for f in
    select j.empresa_id, j.trabajador_id, j.id as jornada_id, h as franja_inicio, h + interval '1 hour' as franja_fin,
           (case when h + interval '1 hour' = hd.fin then hd.fin + margen_cierre_reporte(j.empresa_id)
                 else h + interval '1 hour' end)
             + extension_pausas(j.trabajador_id, h, h + interval '1 hour') as cierre
    from jornadas j
    cross join lateral horario_del_dia(j.trabajador_id, v_hoy) hd
    cross join lateral generate_series(hd.inicio, hd.fin - interval '1 hour', interval '1 hour') as h
    where j.fecha = v_hoy
      and not franja_no_aplica(j.trabajador_id, h)
      and not exists (select 1 from reportes_actividad r where r.trabajador_id = j.trabajador_id and r.franja_inicio = h)
      and not exists (select 1 from pausas p where p.trabajador_id = j.trabajador_id and p.fin is null
                        and p.inicio < h + interval '1 hour')
  loop
    if ventana_en_pausa(f.trabajador_id, f.franja_inicio, f.franja_fin) then
      if now() >= f.franja_fin then
        insert into reportes_actividad (empresa_id, trabajador_id, jornada_id, franja_inicio, franja_fin, estado, recibido_en)
        values (f.empresa_id, f.trabajador_id, f.jornada_id, f.franja_inicio, f.franja_fin, 'en_pausa', null);
      end if;
      continue;
    end if;
    if now() < f.cierre then continue; end if;

    select max(ultimo_contacto) into v_contacto from dispositivos where trabajador_id = f.trabajador_id and activo;
    if v_contacto is null or v_contacto < f.cierre then
      -- Sin contacto desde antes del cierre: puede tener el reporte guardado sin señal
      insert into reportes_actividad (empresa_id, trabajador_id, jornada_id, franja_inicio, franja_fin, estado,
                                      recibido_en, cierre_ventana)
      values (f.empresa_id, f.trabajador_id, f.jornada_id, f.franja_inicio, f.franja_fin, 'pendiente'::text::estado_reporte,
              null, f.cierre);
      continue;
    end if;

    insert into reportes_actividad (empresa_id, trabajador_id, jornada_id, franja_inicio, franja_fin, estado, recibido_en,
                                    extension_min, extension_texto)
    values (f.empresa_id, f.trabajador_id, f.jornada_id, f.franja_inicio, f.franja_fin, 'no_reporto', null,
            round(extract(epoch from extension_pausas(f.trabajador_id, f.franja_inicio, f.franja_fin)) / 60),
            texto_extension(f.trabajador_id, f.franja_inicio, f.franja_fin));
    insert into alertas (empresa_id, trabajador_id, tipo, mensaje)
    values (f.empresa_id, f.trabajador_id, 'no_reporto',
      format('No reportó la hora %s – %s',
        to_char(f.franja_inicio at time zone 'America/Bogota', 'HH24:MI'),
        to_char(f.franja_fin at time zone 'America/Bogota', 'HH24:MI')));
    n := n + 1;
  end loop;
  return n;
end $$;

-- "Pendiente – sin conexión" → "No reportó" cuando: venció el plazo de la empresa, o el celular volvió a tener
-- contacto (10 minutos después del cierre, tiempo para que la cola envíe) y el reporte no llegó.
create or replace function vencer_pendientes() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer := 0;
  r record;
begin
  for r in
    select ra.id, ra.empresa_id, ra.trabajador_id, ra.franja_inicio, ra.franja_fin, ra.jornada_id
    from reportes_actividad ra
    where ra.estado::text = 'pendiente'
      and (now() > limite_sin_conexion(ra.empresa_id, ra.cierre_ventana)
           or exists (select 1 from dispositivos d where d.trabajador_id = ra.trabajador_id and d.activo
                        and d.ultimo_contacto > ra.cierre_ventana + interval '10 minutes'))
  loop
    update reportes_actividad set estado = 'no_reporto' where id = r.id;
    insert into alertas (empresa_id, trabajador_id, tipo, mensaje)
    values (r.empresa_id, r.trabajador_id, 'no_reporto',
      format('No reportó la hora %s – %s (%s)',
        to_char(r.franja_inicio at time zone 'America/Bogota', 'HH24:MI'),
        to_char(r.franja_fin at time zone 'America/Bogota', 'HH24:MI'),
        to_char(r.franja_inicio at time zone 'America/Bogota', 'DD/MM')));
    perform recalcular_eficiencia(r.jornada_id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Eficiencia de una jornada (sin "En pausa" ni "Pendiente"; cuentan los hechos sin señal y los aceptados)
create or replace function recalcular_eficiencia(p_jornada uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_jornada is null then return; end if;
  update jornadas j set
    reportes_esperados = r.esperados,
    reportes_enviados = r.enviados,
    eficiencia_pct = case when r.esperados > 0 then round(100.0 * r.enviados / r.esperados) end
  from (
    select count(*) filter (where estado::text not in ('en_pausa', 'pendiente')) as esperados,
           count(*) filter (where reporte_cuenta(estado::text, aceptado_por)) as enviados
    from reportes_actividad ra
    join jornadas jj on jj.id = p_jornada
    where ra.trabajador_id = jj.trabajador_id
      and (ra.franja_inicio at time zone 'America/Bogota')::date = jj.fecha
  ) r
  where j.id = p_jornada;
end $$;

-- Reemplaza la de 0016
create or replace function cerrar_jornada_completa(p_jornada uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform cerrar_pausas_vencidas();
  perform marcar_no_reporto();
  perform cerrar_jornada(p_jornada);
  perform recalcular_eficiencia(p_jornada);
  update jornadas set cerrada_en = now() where id = p_jornada;
end $$;

-- Si llega un reporte hecho sin señal a una jornada ya cerrada, se recalcula su eficiencia
create or replace function recalcular_tras_reporte() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.enviado_sin_conexion then
    perform recalcular_eficiencia(coalesce(new.jornada_id,
      (select id from jornadas where trabajador_id = new.trabajador_id
         and fecha = (new.franja_inicio at time zone 'America/Bogota')::date)));
  end if;
  return new;
end $$;
create trigger trg_recalcular_tras_reporte after insert or update of aceptado_por on reportes_actividad
  for each row execute function recalcular_tras_reporte();

-- Aceptar un reporte que llegó fuera de plazo (perfiles con web.reportes.aceptarFueraPlazo). Queda en la bitácora.
create or replace function aceptar_reporte_fuera_de_plazo(p_reporte uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  r reportes_actividad;
begin
  select * into r from reportes_actividad where id = p_reporte;
  if not found or r.estado::text <> 'fuera_de_plazo' then raise exception 'reporte_invalido'; end if;
  if not (mi_rol() = 'superadmin' or (r.empresa_id = mi_empresa() and tiene_permiso('web.reportes.aceptarFueraPlazo'))) then
    raise exception 'sin_permiso';
  end if;
  if r.aceptado_por is not null then return; end if;
  update reportes_actividad set aceptado_por = auth.uid(), aceptado_en = now() where id = p_reporte;
  perform registrar_bitacora(r.empresa_id, 'Aceptó un reporte fuera de plazo',
    format('%s · %s', (select concat_ws(' ', nombres, apellidos) from perfiles where id = r.trabajador_id),
           to_char(r.franja_inicio at time zone 'America/Bogota', 'DD/MM HH24:MI')),
    '"No reportó"'::jsonb, '"Reportó (aceptado)"'::jsonb);
end $$;

-- Alerta "sin conexión": dentro del horario, el celular lleva más de N minutos (configurable) sin contacto.
-- Una alerta por cada corte (no se repite mientras siga sin contacto).
create or replace function alertar_sin_conexion() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer := 0;
  f record;
  v_hoy date := (now() at time zone 'America/Bogota')::date;
begin
  for f in
    select j.empresa_id, j.trabajador_id, d.ultimo_contacto,
           coalesce(c.alerta_sin_conexion_min, 60) as minutos
    from jornadas j
    cross join lateral horario_del_dia(j.trabajador_id, v_hoy) hd
    join dispositivos d on d.trabajador_id = j.trabajador_id and d.activo
    left join configuracion_empresa c on c.empresa_id = j.empresa_id
    where j.fecha = v_hoy
      and now() between hd.inicio and hd.fin
      and d.ultimo_contacto is not null
      and d.ultimo_contacto < now() - make_interval(mins => coalesce(c.alerta_sin_conexion_min, 60))
      and not franja_no_aplica(j.trabajador_id, date_trunc('hour', now()))
      and not exists (select 1 from alertas a where a.trabajador_id = j.trabajador_id
                        and a.tipo::text = 'sin_conexion' and a.ocurrida_en > d.ultimo_contacto)
  loop
    insert into alertas (empresa_id, trabajador_id, tipo, mensaje)
    values (f.empresa_id, f.trabajador_id, 'sin_conexion',
      format('Su celular no envía datos desde las %s (más de %s min dentro del horario). Puede estar sin señal, apagado o sin datos.',
             to_char(f.ultimo_contacto at time zone 'America/Bogota', 'HH24:MI'), f.minutos));
    n := n + 1;
  end loop;
  return n;
end $$;

-- Los perfiles con el permiso ven la alerta "sin conexión"
create policy alertas_sin_conexion_permiso on alertas for select using (
  empresa_id = mi_empresa() and tipo::text = 'sin_conexion' and tiene_permiso('web.alertas.sinConexion'));

-- Programar con pg_cron:
--   select cron.schedule('vencer-pendientes', '*/10 * * * *', 'select vencer_pendientes()');
--   select cron.schedule('alertar-sin-conexion', '*/5 * * * *', 'select alertar_sin_conexion()');
