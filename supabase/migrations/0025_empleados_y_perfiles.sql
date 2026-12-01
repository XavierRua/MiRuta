-- =============================================================
-- 0025 · Todos los empleados se crean en "Trabajadores"; el perfil decide qué usa cada uno
--
-- Decisión (1 de diciembre de 2026):
--   1. El administrador de la empresa crea a TODO empleado en "Trabajadores" (mensajero, auxiliar SG-SST, jefe…).
--   2. Queda SIN PERFIL: no puede entrar a la app ni a la web hasta que le asignen uno.
--   3. En "Perfiles y permisos" lo agrega a un perfil. Si ninguno le sirve, crea uno nuevo con sus permisos.
--   4. El perfil decide qué usa:
--        · permisos de la app  → usa la app y el GPS lo sigue (sale en el mapa);
--        · permisos de la web  → entra a la web (y puede tener zonas a cargo, 0024);
--        · de los dos          → las dos cosas.
-- La tabla trabajadores guarda a todos los empleados (antes solo a los de la app).
-- =============================================================

comment on table trabajadores is
  'Todos los empleados de la empresa (app, web o ambos). Qué usa cada uno lo decide su perfil (perfiles.perfil_id).';

-- ---------- ¿Usa la app? ¿Usa la web? (según los permisos de su perfil) ----------
create or replace function perfil_usa_app(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfil_permisos where perfil_id = p_perfil and permiso not like 'web.%')
$$;
create or replace function perfil_usa_web(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfil_permisos where perfil_id = p_perfil and permiso like 'web.%')
$$;

-- Personas que el GPS sigue y salen en el mapa: las que tienen un perfil con permisos de la app
create or replace view v_empleados_app as
  select t.* from trabajadores t join perfiles p on p.id = t.id
  where p.activo and p.perfil_id is not null and perfil_usa_app(p.perfil_id);

-- ---------- El rol interno sigue al perfil ----------
-- rol 'supervisor' = entra a la web (puede ver a otros trabajadores); 'trabajador' = solo la app (se ve a sí mismo).
-- Los administradores no cambian.
create or replace function rol_segun_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rol in ('trabajador', 'supervisor') then
    new.rol := case when new.perfil_id is not null and perfil_usa_web(new.perfil_id)
                    then 'supervisor' else 'trabajador' end;
  end if;
  return new;
end $$;

drop trigger if exists trg_rol_segun_perfil on perfiles;
create trigger trg_rol_segun_perfil before insert or update of perfil_id, rol on perfiles
  for each row execute function rol_segun_perfil();

-- Si se encienden o apagan permisos de un perfil, se recalcula el rol de sus personas
create or replace function recalcular_rol_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update perfiles set perfil_id = perfil_id
  where perfil_id = coalesce(new.perfil_id, old.perfil_id);
  return null;
end $$;

drop trigger if exists trg_recalcular_rol_perfil on perfil_permisos;
create trigger trg_recalcular_rol_perfil after insert or delete on perfil_permisos
  for each row execute function recalcular_rol_perfil();

-- Si deja de entrar a la web, pierde sus zonas a cargo
create or replace function limpiar_grupos_sin_web() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rol = 'trabajador' and old.rol is distinct from 'trabajador' then
    delete from grupos_a_cargo where persona_id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists trg_limpiar_grupos_sin_web on perfiles;
create trigger trg_limpiar_grupos_sin_web after update of rol on perfiles
  for each row execute function limpiar_grupos_sin_web();

-- ---------- Sin perfil = sin acceso (reemplaza la de 0022) ----------
create or replace function acceso_usuario(p_usuario uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p.rol = 'superadmin' then 'total'
    when not p.activo then 'ninguno'
    when p.rol <> 'admin' and p.perfil_id is null then 'ninguno'
    when e.situacion = 'historico' then 'ninguno'
    when suspendida_desde(e.id) is not null then
      case when p.rol = 'admin'
                and (now() at time zone 'America/Bogota')::date <= suspendida_desde(e.id) + e.dias_consulta - 1
           then 'consulta' else 'ninguno' end
    when e.situacion = 'revision' and not coalesce(e.revision_con_acceso, false) then 'consulta'
    else 'total'
  end
  from perfiles p left join empresas e on e.id = p.empresa_id
  where p.id = p_usuario
$$;

-- Empleados sin perfil (para el aviso "persona sin perfil" del administrador)
create or replace function empleados_sin_perfil() returns table (id uuid, nombres text, apellidos text, cargo text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nombres, p.apellidos, t.cargo
  from perfiles p left join trabajadores t on t.id = p.id
  where p.empresa_id = mi_empresa() and p.rol not in ('admin', 'superadmin') and p.perfil_id is null and p.activo
    and tiene_permiso('web.perfiles.gestionar')
$$;
