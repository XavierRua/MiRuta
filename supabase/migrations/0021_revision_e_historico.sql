-- =============================================================
-- MiRuta · 0021 · Cuentas en revisión e histórico (decisión del 1 de diciembre de 2026)
-- En "Empresas y planes" las empresas se separan en cuatro tarjetas: Activas, En revisión, Suspendidas e Histórico.
--   · En revisión: documentación incompleta, cuenta que vuelve del histórico u otro ajuste. El administrador de
--     la aplicación elige si la empresa sigue con acceso (solo ve el aviso) o queda sin acceso (solo consulta).
--   · Histórico: clientes que ya no están. Solo se archiva una empresa suspendida. Los datos se conservan.
--     Restablecer la pasa a En revisión sin acceso.
-- Todo es manual, con motivo obligatorio, y queda en el historial de la cuenta y en la bitácora.
-- Requiere 0001 a 0020.
-- =============================================================

alter table empresas
  add column if not exists situacion text not null default 'normal' check (situacion in ('normal', 'revision', 'historico')),
  add column if not exists revision_motivo text,
  add column if not exists revision_con_acceso boolean,
  add column if not exists revision_desde timestamptz,
  add column if not exists historico_motivo text,
  add column if not exists historico_desde timestamptz;

-- El historial de la cuenta (0020) ahora guarda todos los cambios de estado
alter table suspensiones_empresa drop constraint if exists suspensiones_empresa_accion_check;
alter table suspensiones_empresa add constraint suspensiones_empresa_accion_check
  check (accion in ('suspendio', 'reactivo', 'revision', 'aprobo', 'historico', 'restablecio'));
alter table suspensiones_empresa add column if not exists con_acceso boolean;

-- Estado (reemplaza el de 0019): histórico y revisión primero
create or replace function estado_empresa(p_empresa uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when e.situacion = 'historico' then 'historico'
    when e.situacion = 'revision' then 'revision'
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

-- Estado por pago, sin tener en cuenta la revisión (para saber si una cuenta en revisión con acceso sigue al día)
create or replace function estado_pago_empresa(p_empresa uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when e.suspendida_manual or not e.activa then 'suspendida'
    when e.pagado_hasta is null then
      case when e.dias_prueba > 0 and hoy <= (e.creada_en at time zone 'America/Bogota')::date + e.dias_prueba - 1
           then 'prueba' else 'suspendida' end
    when hoy > e.pagado_hasta + e.dias_adicionales then 'suspendida'
    else 'activa'
  end
  from empresas e, (select (now() at time zone 'America/Bogota')::date as hoy) h
  where e.id = p_empresa
$$;

-- ¿Puede escribir (web) y registrar (app)? No: histórico, suspendida, o en revisión sin acceso.
create or replace function empresa_operativa(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when e.situacion = 'historico' then false
      when e.situacion = 'revision' and not coalesce(e.revision_con_acceso, false) then false
      else estado_pago_empresa(e.id) <> 'suspendida'
    end
    from empresas e where e.id = p_empresa), true)
$$;

-- Cambios de estado de la cuenta (solo el administrador de la aplicación). Reemplaza suspender_empresa() de 0020.
--   suspender · reactivar · revision (p_con_acceso) · aprobar · historico (solo suspendidas) · restablecer
create or replace function cambiar_estado_cuenta(p_empresa uuid, p_accion text, p_motivo text,
                                                 p_con_acceso boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare
  e empresas;
  v_antes text := estado_empresa(p_empresa);
  v_registro text;
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  if char_length(trim(coalesce(p_motivo, ''))) < 10 then
    raise exception 'falta_motivo: escribe el motivo (mínimo 10 letras)';
  end if;
  select * into e from empresas where id = p_empresa for update;

  case p_accion
    when 'suspender' then
      if e.suspendida_manual then raise exception 'sin_cambio: ya está suspendida'; end if;
      update empresas set suspendida_manual = true, suspension_motivo = trim(p_motivo), suspendida_en = now(),
                          suspendida_por = auth.uid() where id = p_empresa;
      v_registro := 'suspendio';
    when 'reactivar' then
      if not e.suspendida_manual then raise exception 'sin_cambio: no está suspendida a mano'; end if;
      update empresas set suspendida_manual = false, suspension_motivo = null, suspendida_en = null,
                          suspendida_por = null where id = p_empresa;
      v_registro := 'reactivo';
    when 'revision' then
      if e.situacion <> 'normal' then raise exception 'sin_cambio: la cuenta ya está en revisión o en histórico'; end if;
      update empresas set situacion = 'revision', revision_motivo = trim(p_motivo),
                          revision_con_acceso = coalesce(p_con_acceso, true), revision_desde = now()
      where id = p_empresa;
      v_registro := 'revision';
    when 'aprobar' then
      if e.situacion <> 'revision' then raise exception 'sin_cambio: la cuenta no está en revisión'; end if;
      update empresas set situacion = 'normal', revision_motivo = null, revision_con_acceso = null,
                          revision_desde = null where id = p_empresa;
      v_registro := 'aprobo';
    when 'historico' then
      if v_antes <> 'suspendida' then raise exception 'solo_suspendidas: solo una empresa suspendida pasa a histórico'; end if;
      update empresas set situacion = 'historico', historico_motivo = trim(p_motivo), historico_desde = now()
      where id = p_empresa;
      v_registro := 'historico';
    when 'restablecer' then
      if e.situacion <> 'historico' then raise exception 'sin_cambio: la empresa no está en histórico'; end if;
      update empresas set situacion = 'revision', historico_motivo = null, historico_desde = null,
                          suspendida_manual = false, suspension_motivo = null, suspendida_en = null,
                          revision_motivo = trim(p_motivo), revision_con_acceso = false, revision_desde = now()
      where id = p_empresa;
      v_registro := 'restablecio';
    else
      raise exception 'accion_invalida: %', p_accion;
  end case;

  insert into suspensiones_empresa (empresa_id, accion, motivo, con_acceso)
  values (p_empresa, v_registro, trim(p_motivo), case when p_accion = 'revision' then p_con_acceso end);

  -- Aviso al administrador de la empresa (también lo ve arriba en su web)
  if p_accion in ('suspender', 'reactivar', 'revision', 'aprobar') then
    insert into alertas (empresa_id, tipo, mensaje)
    values (p_empresa, 'cuenta_suspendida', case p_accion
      when 'suspender' then 'Cuenta suspendida por MiRuta. Motivo: ' || trim(p_motivo) || '. Comunícate con MiRuta.'
      when 'reactivar' then 'MiRuta reactivó la cuenta. ' || trim(p_motivo)
      when 'revision' then 'Cuenta en revisión por MiRuta' || case when p_con_acceso then '' else ' (sin acceso)' end
                           || '. ' || trim(p_motivo)
      else 'MiRuta aprobó la revisión de la cuenta. ' || trim(p_motivo) end);
  end if;

  perform registrar_bitacora(p_empresa,
    case p_accion
      when 'suspender' then 'Suspendió la empresa'
      when 'reactivar' then 'Reactivó la empresa'
      when 'revision' then 'Puso la cuenta en revisión'
      when 'aprobar' then 'Aprobó la revisión de la cuenta'
      when 'historico' then 'Pasó la empresa a histórico'
      else 'Restableció la empresa del histórico' end,
    trim(p_motivo), to_jsonb(v_antes), to_jsonb(estado_empresa(p_empresa)));
end $$;

-- La función de 0020 queda como atajo
create or replace function suspender_empresa(p_empresa uuid, p_suspender boolean, p_motivo text) returns void
language sql security definer set search_path = public as $$
  select cambiar_estado_cuenta(p_empresa, case when p_suspender then 'suspender' else 'reactivar' end, p_motivo)
$$;

-- Tiempo que lleva suspendida cada empresa (para la tarjeta "Suspendidas")
create or replace view v_empresas_suspendidas with (security_invoker = true) as
select e.id, e.nombre, e.acronimo,
       case when e.suspendida_manual then e.suspendida_en::date
            when e.pagado_hasta is null then (e.creada_en at time zone 'America/Bogota')::date + e.dias_prueba
            else e.pagado_hasta + e.dias_adicionales + 1 end as suspendida_desde,
       (now() at time zone 'America/Bogota')::date -
       case when e.suspendida_manual then e.suspendida_en::date
            when e.pagado_hasta is null then (e.creada_en at time zone 'America/Bogota')::date + e.dias_prueba
            else e.pagado_hasta + e.dias_adicionales + 1 end as dias_suspendida,
       e.suspension_motivo
from empresas e
where estado_empresa(e.id) = 'suspendida';
