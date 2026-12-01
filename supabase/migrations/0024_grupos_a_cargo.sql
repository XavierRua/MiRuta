-- =============================================================
-- 0024 · Grupos a cargo: cada supervisor ve solo a su gente (Mapa en vivo y demás pantallas)
--
-- Regla:
--   · Administrador de la aplicación y administrador de la empresa: ven a todos los trabajadores.
--   · Persona de la web (perfil: jefe, coordinador, SG-SST…):
--       - si tiene grupos a cargo → solo ve a los trabajadores de esos grupos;
--       - si no tiene ninguno    → ve a todos los trabajadores de su empresa.
--   · Trabajador: solo se ve a sí mismo.
-- Los grupos a cargo los asigna el administrador de la empresa (o quien tenga web.perfiles.gestionar)
-- en "Perfiles y permisos". Cada cambio queda en la bitácora.
-- =============================================================

create table if not exists grupos_a_cargo (
  empresa_id uuid not null references empresas(id) on delete cascade,
  persona_id uuid not null references perfiles(id) on delete cascade,
  grupo_id uuid not null references grupos(id) on delete cascade,
  asignado_por uuid references perfiles(id) on delete set null default auth.uid(),
  asignado_en timestamptz not null default now(),
  primary key (persona_id, grupo_id)
);
create index if not exists grupos_a_cargo_grupo on grupos_a_cargo (grupo_id);

comment on table grupos_a_cargo is
  'Grupos que supervisa cada persona de la web. Sin filas = ve a todos los trabajadores de su empresa.';

-- La persona y el grupo deben ser de la misma empresa
create or replace function validar_grupo_a_cargo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from perfiles where id = new.persona_id and empresa_id = new.empresa_id and rol <> 'trabajador') then
    raise exception 'La persona no es de esta empresa o es un trabajador de la app';
  end if;
  if not exists (select 1 from grupos where id = new.grupo_id and empresa_id = new.empresa_id) then
    raise exception 'El grupo no es de esta empresa';
  end if;
  return new;
end $$;

drop trigger if exists trg_validar_grupo_a_cargo on grupos_a_cargo;
create trigger trg_validar_grupo_a_cargo before insert or update on grupos_a_cargo
  for each row execute function validar_grupo_a_cargo();

-- Lo que había antes: el supervisor con un grupo en perfiles.grupo_id pasa a tenerlo a cargo
insert into grupos_a_cargo (empresa_id, persona_id, grupo_id, asignado_por)
select p.empresa_id, p.id, p.grupo_id, null
from perfiles p
where p.rol = 'supervisor' and p.grupo_id is not null and p.empresa_id is not null
on conflict do nothing;

-- ---------- Seguridad ----------
alter table grupos_a_cargo enable row level security;

drop policy if exists grupos_a_cargo_leer on grupos_a_cargo;
create policy grupos_a_cargo_leer on grupos_a_cargo for select using (
  mi_rol() = 'superadmin'
  or (empresa_id = mi_empresa() and (persona_id = auth.uid() or tiene_permiso('web.perfiles.gestionar')))
);

drop policy if exists grupos_a_cargo_gestionar on grupos_a_cargo;
create policy grupos_a_cargo_gestionar on grupos_a_cargo for all
  using (mi_rol() = 'superadmin' or (empresa_id = mi_empresa() and tiene_permiso('web.perfiles.gestionar')))
  with check (mi_rol() = 'superadmin' or (empresa_id = mi_empresa() and tiene_permiso('web.perfiles.gestionar')));

-- Grupos que tiene a cargo el usuario actual (vacío = ve a todos)
create or replace function mis_grupos_a_cargo() returns setof uuid
language sql stable security definer set search_path = public as $$
  select grupo_id from grupos_a_cargo where persona_id = auth.uid() and empresa_id = mi_empresa()
$$;

-- ¿Puede el usuario actual ver los datos de este trabajador? (reemplaza la de 0001)
create or replace function puede_ver_trabajador(t_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case mi_rol()
    when 'superadmin' then true
    when 'admin' then exists (select 1 from perfiles p where p.id = t_id and p.empresa_id = mi_empresa())
    when 'supervisor' then exists (
      select 1 from perfiles p
      where p.id = t_id and p.empresa_id = mi_empresa()
        and (
          p.id = auth.uid()
          or not exists (select 1 from mis_grupos_a_cargo())
          or p.grupo_id in (select * from mis_grupos_a_cargo())
        )
    )
    when 'trabajador' then t_id = auth.uid()
    else false
  end
$$;

-- Bitácora: quién asignó o quitó un grupo a cargo
drop trigger if exists trg_bitacora_grupos_a_cargo on grupos_a_cargo;
create trigger trg_bitacora_grupos_a_cargo after insert or update or delete on grupos_a_cargo
  for each row execute function auditar();
