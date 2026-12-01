-- =============================================================
-- MiRuta · 0020 · Suspensión manual con motivo (decisión del 1 de diciembre de 2026)
-- Además de la suspensión automática (fin de la prueba o de los días adicionales sin pago), el administrador
-- de la aplicación puede suspender una empresa a mano: incumplimiento del contrato, pausa pedida por el
-- cliente, terminación, pago reversado o seguridad. Pide confirmación y motivo (obligatorio); al reactivar,
-- una nota. Queda en la bitácora y en el historial de la empresa, y el cliente ve el motivo en su web.
-- Requiere 0001 a 0019.
-- =============================================================

alter type tipo_alerta add value if not exists 'cuenta_suspendida';

alter table empresas
  add column if not exists suspension_motivo text,
  add column if not exists suspendida_en timestamptz,
  add column if not exists suspendida_por uuid references perfiles(id);

create table suspensiones_empresa (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references empresas(id) on delete cascade,
  accion text not null check (accion in ('suspendio', 'reactivo')),
  motivo text not null check (char_length(motivo) >= 10),
  por uuid references perfiles(id) default auth.uid(),
  fecha timestamptz not null default now()
);
create index suspensiones_empresa_fecha on suspensiones_empresa (empresa_id, fecha desc);
alter table suspensiones_empresa enable row level security;
-- La ve el administrador de la aplicación y el de la empresa; se escribe solo con suspender_empresa()
create policy suspensiones_leer on suspensiones_empresa for select using (
  mi_rol() = 'superadmin' or (empresa_id = mi_empresa() and mi_rol() = 'admin'));

create or replace function suspender_empresa(p_empresa uuid, p_suspender boolean, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare
  e empresas;
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  if char_length(trim(coalesce(p_motivo, ''))) < 10 then
    raise exception 'falta_motivo: escribe el motivo (mínimo 10 letras)';
  end if;
  select * into e from empresas where id = p_empresa for update;
  if e.suspendida_manual = p_suspender then
    raise exception 'sin_cambio: la empresa ya está %', case when p_suspender then 'suspendida' else 'activa' end;
  end if;
  update empresas set suspendida_manual = p_suspender,
                      suspension_motivo = case when p_suspender then trim(p_motivo) end,
                      suspendida_en = case when p_suspender then now() end,
                      suspendida_por = case when p_suspender then auth.uid() end
  where id = p_empresa;
  insert into suspensiones_empresa (empresa_id, accion, motivo)
  values (p_empresa, case when p_suspender then 'suspendio' else 'reactivo' end, trim(p_motivo));
  -- Aviso al administrador de la empresa (lo ve también arriba en su web)
  insert into alertas (empresa_id, tipo, mensaje)
  values (p_empresa, 'cuenta_suspendida',
          case when p_suspender then 'Cuenta suspendida por MiRuta. Motivo: ' || trim(p_motivo) || '. Comunícate con MiRuta.'
               else 'MiRuta reactivó la cuenta. ' || trim(p_motivo) end);
  perform registrar_bitacora(p_empresa,
    case when p_suspender then 'Suspendió la empresa' else 'Reactivó la empresa' end,
    trim(p_motivo),
    to_jsonb(case when p_suspender then 'Activa' else 'Suspendida: ' || coalesce(e.suspension_motivo, '') end),
    to_jsonb(case when p_suspender then 'Suspendida: ' || trim(p_motivo) else 'Activa' end));
end $$;

create trigger trg_bitacora_suspensiones_empresa after insert on suspensiones_empresa
  for each row execute function auditar();
