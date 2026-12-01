-- =============================================================
-- MiRuta · 0022 · Quién entra cuando la cuenta está suspendida o en histórico (decisión del 1 de diciembre de 2026)
--   · Histórico: nadie de la empresa entra desde el primer día (ni web ni app).
--   · Suspendida: los trabajadores (app) y los perfiles distintos al administrador quedan sin acceso desde el
--     primer día. El administrador de la empresa entra solo a consultar y descargar durante los "días de
--     consulta" (30 por defecto; el administrador de la aplicación los cambia por empresa). Vencidos, nadie entra.
--   · En revisión sin acceso: todos solo consultan (como en 0021).
-- Requiere 0001 a 0021.
-- =============================================================

alter table empresas
  add column if not exists dias_consulta integer not null default 30 check (dias_consulta between 0 and 180);

-- Desde cuándo está suspendida (manual, fin de la prueba o falta de pago); null si no lo está
create or replace function suspendida_desde(p_empresa uuid) returns date
language sql stable security definer set search_path = public as $$
  select case
    when estado_pago_empresa(e.id) <> 'suspendida' then null
    when e.suspendida_manual then (e.suspendida_en at time zone 'America/Bogota')::date
    when e.pagado_hasta is null then (e.creada_en at time zone 'America/Bogota')::date + e.dias_prueba
    else e.pagado_hasta + e.dias_adicionales + 1
  end
  from empresas e where e.id = p_empresa
$$;

-- Acceso de un usuario de la empresa: 'total' · 'consulta' · 'ninguno'
create or replace function acceso_usuario(p_usuario uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p.rol = 'superadmin' then 'total'
    when not p.activo then 'ninguno'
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

-- Sin acceso = sin empresa: todas las políticas de lectura y escritura comparan con mi_empresa(),
-- así que la persona no ve ni registra nada. (Reemplaza las de 0019.)
create or replace function mi_empresa() returns uuid
language sql stable security definer set search_path = public as $$
  select p.empresa_id from perfiles p
  where p.id = auth.uid() and p.activo and acceso_usuario(p.id) <> 'ninguno'
$$;
create or replace function mi_rol() returns rol_usuario
language sql stable security definer set search_path = public as $$
  select p.rol from perfiles p
  where p.id = auth.uid() and p.activo and acceso_usuario(p.id) <> 'ninguno'
$$;

-- Lo consultan la web y la app al entrar, para mostrar el aviso o la pantalla "sin acceso"
create or replace function estado_acceso()
returns table (acceso text, estado text, motivo text, consulta_hasta date)
language sql stable security definer set search_path = public as $$
  select acceso_usuario(p.id), estado_empresa(e.id),
         coalesce(e.suspension_motivo, e.revision_motivo, e.historico_motivo),
         case when suspendida_desde(e.id) is not null and p.rol = 'admin'
              then suspendida_desde(e.id) + e.dias_consulta - 1 end
  from perfiles p left join empresas e on e.id = p.empresa_id
  where p.id = auth.uid()
$$;

-- Los trabajadores tampoco pueden activar un celular de una empresa sin acceso
create or replace function validar_activacion_acceso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if acceso_usuario(new.trabajador_id) <> 'total' then
    raise exception 'empresa_sin_acceso: la cuenta de la empresa está suspendida o sin servicio';
  end if;
  return new;
end $$;
create trigger trg_validar_activacion_acceso before insert on dispositivos
  for each row execute function validar_activacion_acceso();

-- Avisos (reemplaza el de 0019): al suspender por falta de pago o fin de la prueba se le dice al cliente hasta
-- cuándo puede descargar su información
create or replace function aviso_consulta() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer := 0;
  e record;
  v_hoy date := (now() at time zone 'America/Bogota')::date;
begin
  for e in select id, dias_consulta, suspendida_desde(id) as desde from empresas
           where situacion = 'normal' and suspendida_desde(id) = v_hoy loop
    insert into alertas (empresa_id, tipo, mensaje)
    values (e.id, 'cuenta_suspendida',
      format('La cuenta está suspendida. El administrador puede entrar a consultar y descargar la información hasta el %s; después ya no podrá entrar.',
             to_char(e.desde + e.dias_consulta - 1, 'DD/MM/YYYY')));
    n := n + 1;
  end loop;
  return n;
end $$;
-- Programar con pg_cron:
--   select cron.schedule('aviso-consulta', '5 13 * * *', 'select aviso_consulta()');
