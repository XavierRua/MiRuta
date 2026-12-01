-- =============================================================
-- 0025 · Personas de la web (jefes, coordinadores, auxiliares, SG-SST…)
--
-- Son las personas que solo usan la web (no la app). Las agrega el administrador de la empresa (o quien tenga
-- web.perfiles.gestionar) en "Perfiles y permisos" → "Agregar persona de la web", con su perfil y sus zonas
-- a cargo (grupos_a_cargo, 0024).
--
-- Flujo (Edge Function "invitar-persona-web", con la clave de servicio):
--   1. Revisa que quien la llama pueda gestionar perfiles en esa empresa (tiene_permiso('web.perfiles.gestionar')).
--   2. auth.admin.inviteUserByEmail(correo) → le llega el correo para crear su contraseña.
--   3. Inserta en perfiles (rol 'supervisor', perfil_id elegido), en personas_web y en grupos_a_cargo.
-- Todo queda en la bitácora.
-- =============================================================

create table if not exists personas_web (
  id uuid primary key references perfiles(id) on delete cascade,
  empresa_id uuid not null references empresas(id) on delete cascade,
  cedula text not null,
  cargo text not null,
  telefono text,
  correo text not null,
  creado_por uuid references perfiles(id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now(),
  unique (empresa_id, cedula),
  unique (correo)
);

comment on table personas_web is
  'Personas que solo usan la web (jefes, coordinadores, auxiliares, SG-SST). Los trabajadores de la app están en trabajadores.';

-- La persona debe ser de la misma empresa y no ser trabajador de la app
create or replace function validar_persona_web() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from perfiles where id = new.id and empresa_id = new.empresa_id and rol = 'supervisor') then
    raise exception 'La persona de la web debe tener un usuario de esta empresa con rol supervisor';
  end if;
  if length(regexp_replace(new.cedula, '\D', '', 'g')) < 6 then
    raise exception 'Cédula no válida';
  end if;
  new.cedula := regexp_replace(new.cedula, '\D', '', 'g');
  new.correo := lower(trim(new.correo));
  if new.correo !~ '^\S+@\S+\.\S+$' then
    raise exception 'Correo no válido';
  end if;
  return new;
end $$;

drop trigger if exists trg_validar_persona_web on personas_web;
create trigger trg_validar_persona_web before insert or update on personas_web
  for each row execute function validar_persona_web();

-- ---------- Seguridad ----------
alter table personas_web enable row level security;

drop policy if exists personas_web_leer on personas_web;
create policy personas_web_leer on personas_web for select using (
  mi_rol() = 'superadmin'
  or (empresa_id = mi_empresa() and (id = auth.uid() or tiene_permiso('web.perfiles.gestionar')))
);

drop policy if exists personas_web_gestionar on personas_web;
create policy personas_web_gestionar on personas_web for all
  using (mi_rol() = 'superadmin' or (empresa_id = mi_empresa() and tiene_permiso('web.perfiles.gestionar')))
  with check (mi_rol() = 'superadmin' or (empresa_id = mi_empresa() and tiene_permiso('web.perfiles.gestionar')));

-- Bitácora
drop trigger if exists trg_bitacora_personas_web on personas_web;
create trigger trg_bitacora_personas_web after insert or update or delete on personas_web
  for each row execute function auditar();
