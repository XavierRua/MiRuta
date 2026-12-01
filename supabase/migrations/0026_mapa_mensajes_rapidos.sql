-- =============================================================
-- 0026 · Mapa en vivo: mensajes rápidos a los trabajadores
--
-- Desde el mapa se escribe a uno o varios trabajadores. A cada uno le llega una notificación a la campana de
-- la app (notificaciones_trabajador, 0008/0015) y la Edge Function "enviar-push" la empuja al celular. Cuando la
-- marca como leída queda la hora (marcar_notificaciones_leidas), así que en Novedades → Notificaciones se ve
-- si la leyó. Cada envío queda en la bitácora.
--
-- Lo demás del mapa no necesita tablas nuevas:
--   · agrupar marcadores y "¿Quién está más cerca?" se calculan en la web;
--   · las visitas de hoy salen de programaciones (0008/0009);
--   · el aviso emergente de alertas nuevas usa la suscripción en tiempo real a la tabla alertas.
-- =============================================================

insert into permisos_catalogo (clave, grupo, descripcion) values
  ('web.mensajes.enviar', 'Web: mapa en vivo', 'Enviar mensajes rápidos a los trabajadores desde el mapa (les llegan a la app)')
on conflict (clave) do nothing;

-- Envía el mismo mensaje a varios trabajadores. Solo a los que la persona puede ver (zonas a cargo, 0024).
-- Devuelve cuántos mensajes se enviaron.
create or replace function enviar_mensaje_rapido(p_trabajadores uuid[], p_texto text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_texto text := trim(p_texto);
  v_de text;
  v_n integer;
begin
  if not tiene_permiso('web.mensajes.enviar') then
    raise exception 'sin_permiso';
  end if;
  if v_texto is null or length(v_texto) < 3 or length(v_texto) > 300 then
    raise exception 'El mensaje debe tener entre 3 y 300 caracteres';
  end if;
  if coalesce(array_length(p_trabajadores, 1), 0) = 0 or array_length(p_trabajadores, 1) > 200 then
    raise exception 'Elige entre 1 y 200 trabajadores';
  end if;
  select concat_ws(' ', nombres, apellidos) into v_de from perfiles where id = auth.uid();

  insert into notificaciones_trabajador (empresa_id, trabajador_id, titulo, cuerpo, datos, tipo, origen, enviada_en)
  select mi_empresa(), t.id, 'Mensaje de ' || coalesce(v_de, 'la empresa'), v_texto,
         jsonb_build_object('de', auth.uid()), 'mensaje', 'servidor', now()
  from trabajadores t
  where t.id = any(p_trabajadores) and t.empresa_id = mi_empresa() and puede_ver_trabajador(t.id);
  get diagnostics v_n = row_count;

  if v_n = 0 then
    raise exception 'Ninguno de esos trabajadores está a tu cargo';
  end if;

  perform registrar_bitacora(mi_empresa(), 'Envió un mensaje rápido', format('%s trabajador(es) · "%s"', v_n, v_texto));
  return v_n;
end $$;

revoke all on function enviar_mensaje_rapido(uuid[], text) from public;
grant execute on function enviar_mensaje_rapido(uuid[], text) to authenticated;
