-- =============================================================
-- 0027 · Atención de alertas
--
-- · Estados: abierta (nadie la ha visto) → vista (alguien la abrió) → cerrada (atendida, con comentario).
--   Las informativas (horas extras, documento por vencer, GPS apagado manualmente, reporte recibido) no se atienden.
-- · Gravedad: crítica, atención o informativa (gravedad_alerta), para ordenarlas en la web.
-- · Atender una o varias con un comentario obligatorio (atender_alertas). Queda quién, cuándo y en la bitácora.
-- · Correo de alertas críticas: a las personas con web.alertas.correoCriticas que ven a ese trabajador
--   (zonas a cargo). La Edge Function "correo-alertas" escucha avisos_correo_alerta y envía el correo
--   (Resend o el correo de Supabase, con plan gratuito).
-- =============================================================

insert into permisos_catalogo (clave, grupo, descripcion) values
  ('web.alertas.atender', 'Web: alertas', 'Atender (cerrar) alertas con un comentario'),
  ('web.alertas.correoCriticas', 'Web: alertas', 'Recibir por correo las alertas críticas de sus trabajadores')
on conflict (clave) do nothing;

alter table alertas
  add column if not exists vista_por uuid references perfiles(id) on delete set null,
  add column if not exists vista_en timestamptz,
  add column if not exists atendida_en timestamptz,
  add column if not exists comentario text;

create or replace function gravedad_alerta(p_tipo text) returns text
language sql immutable as $$
  select case
    when p_tipo in ('salud_no_apto', 'incidente', 'apagado_usuario', 'exceso_velocidad', 'intento_otro_celular',
                    'ubicacion_falsa', 'preoperacional_falla', 'pin_bloqueado', 'salida_area', 'no_reporto')
      then 'critica'
    when p_tipo in ('horas_extra_inicio', 'horas_extra_fin', 'documento_por_vencer', 'gps_apagado_manual',
                    'reporte_recibido')
      then 'informativa'
    else 'atencion'
  end
$$;

-- Al abrirla en la web pasa a "vista" (solo si estaba abierta)
create or replace function marcar_alerta_vista(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update alertas set estado = 'vista', vista_por = auth.uid(), vista_en = now()
  where id = p_id and estado = 'abierta' and empresa_id = mi_empresa()
    and (trabajador_id is null or puede_ver_trabajador(trabajador_id));
end $$;

-- Atender una o varias alertas con el comentario de lo que se hizo. Devuelve cuántas se cerraron.
create or replace function atender_alertas(p_ids bigint[], p_comentario text) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_n integer;
  v_texto text := trim(p_comentario);
begin
  if not tiene_permiso('web.alertas.atender') then
    raise exception 'sin_permiso';
  end if;
  if v_texto is null or length(v_texto) < 5 then
    raise exception 'Escribe qué se hizo (mínimo 5 caracteres)';
  end if;
  update alertas
     set estado = 'cerrada', atendida_por = auth.uid(), atendida_en = now(), comentario = v_texto
   where id = any(p_ids) and estado <> 'cerrada' and empresa_id = mi_empresa()
     and gravedad_alerta(tipo::text) <> 'informativa'
     and (trabajador_id is null or puede_ver_trabajador(trabajador_id));
  get diagnostics v_n = row_count;
  perform registrar_bitacora(mi_empresa(),
    case when v_n = 1 then 'Atendió una alerta' else format('Atendió %s alertas', v_n) end, v_texto);
  return v_n;
end $$;

revoke all on function atender_alertas(bigint[], text) from public;
grant execute on function atender_alertas(bigint[], text) to authenticated;
revoke all on function marcar_alerta_vista(bigint) from public;
grant execute on function marcar_alerta_vista(bigint) to authenticated;

-- Tiempo promedio de atención (minutos) de las alertas cerradas en un periodo
create or replace function tiempo_atencion_alertas(p_desde timestamptz, p_hasta timestamptz) returns numeric
language sql stable security definer set search_path = public as $$
  select round(avg(extract(epoch from (atendida_en - ocurrida_en)) / 60)::numeric, 1)
  from alertas
  where empresa_id = mi_empresa() and estado = 'cerrada' and atendida_en is not null
    and ocurrida_en between p_desde and p_hasta
    and (trabajador_id is null or puede_ver_trabajador(trabajador_id))
$$;

-- ---------- Correo de alertas críticas ----------
-- Cola de correos por enviar: una fila por alerta crítica y destinatario
create table if not exists avisos_correo_alerta (
  id bigint generated always as identity primary key,
  alerta_id bigint not null references alertas(id) on delete cascade,
  correo text not null,
  creado_en timestamptz not null default now(),
  enviado_en timestamptz,
  error text
);
alter table avisos_correo_alerta enable row level security; -- solo la Edge Function (clave de servicio)

-- ¿Quién recibe el correo? Personas de la empresa con el permiso que ven a ese trabajador
create or replace function encolar_correo_alerta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if gravedad_alerta(new.tipo::text) <> 'critica' then
    return new;
  end if;
  insert into avisos_correo_alerta (alerta_id, correo)
  select new.id, u.email
  from perfiles p
  join auth.users u on u.id = p.id
  join perfil_permisos pp on pp.perfil_id = p.perfil_id and pp.permiso = 'web.alertas.correoCriticas'
  where p.empresa_id = new.empresa_id and p.activo and u.email is not null
    and (
      new.trabajador_id is null
      or not exists (select 1 from grupos_a_cargo g where g.persona_id = p.id)
      or exists (
        select 1 from grupos_a_cargo g join perfiles t on t.grupo_id = g.grupo_id
        where g.persona_id = p.id and t.id = new.trabajador_id
      )
    );
  return new;
end $$;

drop trigger if exists trg_correo_alerta on alertas;
create trigger trg_correo_alerta after insert on alertas
  for each row execute function encolar_correo_alerta();
