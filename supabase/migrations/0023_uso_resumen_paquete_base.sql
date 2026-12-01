-- =============================================================
-- MiRuta · 0023 · Resumen del negocio, uso de cada empresa y configuración inicial (1 de diciembre de 2026)
--   · uso_empresas(): qué tanto usa cada empresa MiRuta, para detectar clientes en riesgo de cancelar.
--   · resumen_negocio(): ingresos del mes, ingreso mensual recurrente, clientes nuevos y cancelaciones.
--   · paquete_base: horario, indicadores, formularios y pausas que se copian a cada empresa nueva.
-- Todo solo para el administrador de la aplicación. Requiere 0001 a 0022.
-- =============================================================

-- ---------- Uso de cada empresa ----------
-- Riesgo: ningún trabajador ha activado la app, menos de la mitad la usaron en 7 días, envían menos del 60 %
-- de los reportes, o el administrador no entra a la web hace más de 14 días.
create or replace function uso_empresas()
returns table (empresa_id uuid, nombre text, ultimo_acceso_admin timestamptz, trabajadores_con_app integer,
               usaron_app_7d integer, reportes_7d integer, esperados_7d integer, en_riesgo boolean, motivos text[])
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  return query
  with base as (
    select e.id, e.nombre,
      (select max(u.last_sign_in_at) from perfiles p join auth.users u on u.id = p.id
        where p.empresa_id = e.id and p.rol = 'admin') as ultimo_admin,
      (select count(distinct d.trabajador_id)::integer from dispositivos d where d.empresa_id = e.id and d.activo) as con_app,
      (select count(distinct i.trabajador_id)::integer from ingresos_app i
        where i.empresa_id = e.id and i.tipo = 'ingreso' and i.ocurrido_en > now() - interval '7 days') as usaron,
      (select count(*)::integer from reportes_actividad r where r.empresa_id = e.id
        and r.franja_inicio > now() - interval '7 days' and r.estado::text in ('a_tiempo', 'sin_conexion')) as enviados,
      (select count(*)::integer from reportes_actividad r where r.empresa_id = e.id
        and r.franja_inicio > now() - interval '7 days' and r.estado::text not in ('en_pausa', 'pendiente')) as esperados
    from empresas e
    where e.situacion = 'normal'
  )
  select b.id, b.nombre, b.ultimo_admin, b.con_app, b.usaron, b.enviados, b.esperados,
         cardinality(m.motivos) > 0, m.motivos
  from base b
  cross join lateral (select array_remove(array[
    case when b.con_app = 0 then 'ningún trabajador ha activado la app' end,
    case when b.con_app > 0 and b.usaron * 2 < b.con_app
         then format('solo %s de %s trabajadores usaron la app en 7 días', b.usaron, b.con_app) end,
    case when b.esperados > 0 and b.enviados * 100 < b.esperados * 60
         then format('envían el %s %% de los reportes', round(100.0 * b.enviados / b.esperados)) end,
    case when b.ultimo_admin is null then 'el administrador nunca ha entrado a la web'
         when b.ultimo_admin < now() - interval '14 days'
         then format('el administrador no entra hace %s días', extract(day from now() - b.ultimo_admin)::integer) end
  ], null) as motivos) m;
end $$;

-- ---------- Resumen del negocio ----------
create or replace function resumen_negocio()
returns table (ingresos_mes bigint, ingreso_recurrente bigint, clientes_activos integer, en_prueba integer,
               nuevos_mes integer, cancelaciones_mes integer, por_cobrar integer, pruebas_terminan_7d integer)
language plpgsql stable security definer set search_path = public as $$
declare
  v_mes date := date_trunc('month', now() at time zone 'America/Bogota')::date;
  v_hoy date := (now() at time zone 'America/Bogota')::date;
begin
  if mi_rol() is distinct from 'superadmin' then raise exception 'sin_permiso'; end if;
  return query select
    coalesce((select sum(valor) from pagos_empresa where fecha >= v_mes), 0)::bigint,
    coalesce((select sum(case when ciclo = 'anual' then precio_anual / 12 else precio_mensual end)
              from empresas where pagado_hasta is not null
                and estado_empresa(id) in ('activa', 'por_vencer', 'gracia')), 0)::bigint,
    (select count(*)::integer from empresas where estado_empresa(id) in ('prueba', 'activa', 'por_vencer', 'gracia')),
    (select count(*)::integer from empresas where estado_empresa(id) = 'prueba'),
    (select count(*)::integer from empresas where creada_en >= v_mes),
    (select count(*)::integer from empresas where situacion = 'historico' and historico_desde >= v_mes),
    (select count(*)::integer from empresas where estado_empresa(id) in ('por_vencer', 'gracia')),
    (select count(*)::integer from empresas where estado_empresa(id) = 'prueba'
       and (creada_en at time zone 'America/Bogota')::date + dias_prueba - 1 <= v_hoy + 7);
end $$;

-- ---------- Configuración inicial (paquete base) ----------
create table paquete_base (
  id smallint primary key default 1 check (id = 1),   -- una sola fila
  datos jsonb not null,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references perfiles(id)
);
alter table paquete_base enable row level security;
create policy paquete_base_plataforma on paquete_base for all
  using (mi_rol() = 'superadmin') with check (mi_rol() = 'superadmin');
create trigger trg_bitacora_paquete_base after update on paquete_base for each row execute function auditar();

insert into paquete_base (datos) values ($json${
  "horario": {
    "semana":  { "activo": true,  "inicio": "07:00", "fin": "17:00" },
    "sabado":  { "activo": true,  "inicio": "07:00", "fin": "12:00" },
    "domingo": { "activo": false, "inicio": "08:00", "fin": "12:00" }
  },
  "indicadores": {
    "limite_velocidad_kmh": 60, "eficiencia_verde": 90, "eficiencia_naranja": 70, "tolerancia_salida_min": 3,
    "tolerancia_llegada_min": 10, "bateria_baja_pct": 20, "alerta_sin_conexion_min": 60, "plazo_sin_conexion": "mismo_dia"
  },
  "incluir": { "preguntas_salud": true, "preoperacional": true, "pausas": true, "tipos_actividad": true },
  "preguntas_salud": [
    { "texto": "¿Cómo te sientes hoy?", "tipo": "opciones", "opciones": ["Bien", "Regular", "Mal"], "alerta_si": "Mal" },
    { "texto": "¿Estás en condiciones de trabajar?", "tipo": "si_no", "alerta_si": "No", "es_apto": true },
    { "texto": "¿Tienes algún dolor, malestar o lesión?", "tipo": "si_no" },
    { "texto": "¿Tomaste algún medicamento que afecte tu atención?", "tipo": "si_no", "alerta_si": "Sí" },
    { "texto": "Observaciones (opcional)", "tipo": "texto" }
  ],
  "preoperacional": [
    { "texto": "Frenos", "aplica": ["moto", "carro", "camion"] },
    { "texto": "Luces (altas, bajas, direccionales, stop)", "aplica": ["moto", "carro", "camion"] },
    { "texto": "Llantas (presión y desgaste)", "aplica": ["moto", "carro", "camion"] },
    { "texto": "Espejos", "aplica": ["moto", "carro", "camion"] },
    { "texto": "Pito", "aplica": ["moto", "carro", "camion"] },
    { "texto": "Cadena y kit de arrastre", "aplica": ["moto"] },
    { "texto": "Casco y chaleco reflectivo", "aplica": ["moto"] },
    { "texto": "Cinturones de seguridad", "aplica": ["carro", "camion"] },
    { "texto": "Botiquín y extintor", "aplica": ["carro", "camion"] },
    { "texto": "Documentos al día (SOAT y técnico-mecánica)", "aplica": ["moto", "carro", "camion"], "automatico": "documentos" }
  ],
  "pausas": [
    { "clave": "desayuno", "texto": "Desayuno", "icono": "cafe", "minutos": 15, "unidad": "min", "veces": 1 },
    { "clave": "almuerzo", "texto": "Almuerzo", "icono": "restaurant", "minutos": 60, "unidad": "h", "veces": 1 },
    { "clave": "pausa_activa", "texto": "Pausa activa", "icono": "body", "minutos": 10, "unidad": "min", "bolsa_min": 30, "es_pausa_activa": true }
  ],
  "tipos_actividad": [
    { "clave": "capacitacion", "texto": "Capacitación", "icono": "school" },
    { "clave": "reunion", "texto": "Reunión", "icono": "people" },
    { "clave": "cita_medica", "texto": "Cita médica", "icono": "medkit" },
    { "clave": "diligencia", "texto": "Diligencia autorizada", "icono": "document-text" }
  ]
}$json$::jsonb)
on conflict (id) do nothing;

-- Copia el paquete base a una empresa (al crearla). No toca las empresas que ya existen.
create or replace function aplicar_paquete_base(p_empresa uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  d jsonb := (select datos from paquete_base where id = 1);
  i jsonb := d->'indicadores';
  v_horario uuid;
  dia record;
  x jsonb;
  n integer;
begin
  if d is null then return; end if;
  insert into configuracion_empresa (empresa_id, limite_velocidad_kmh, eficiencia_verde, eficiencia_naranja,
    tolerancia_salida_min, tolerancia_llegada_min, bateria_baja_pct, alerta_sin_conexion_min, plazo_sin_conexion)
  values (p_empresa, (i->>'limite_velocidad_kmh')::int, (i->>'eficiencia_verde')::int, (i->>'eficiencia_naranja')::int,
    (i->>'tolerancia_salida_min')::int, (i->>'tolerancia_llegada_min')::int, (i->>'bateria_baja_pct')::int,
    (i->>'alerta_sin_conexion_min')::int, i->>'plazo_sin_conexion')
  on conflict (empresa_id) do nothing;

  -- Horario base para toda la empresa (lunes a viernes, sábado y domingo si están activos)
  insert into horarios (empresa_id, nombre) values (p_empresa, 'Horario base') returning id into v_horario;
  for dia in select * from (values (1, 'semana'), (2, 'semana'), (3, 'semana'), (4, 'semana'), (5, 'semana'),
                                   (6, 'sabado'), (7, 'domingo')) as t(dia_semana, clave) loop
    if (d->'horario'->dia.clave->>'activo')::boolean then
      insert into horario_franjas (horario_id, dia_semana, hora_inicio, hora_fin)
      values (v_horario, dia.dia_semana, (d->'horario'->dia.clave->>'inicio')::time, (d->'horario'->dia.clave->>'fin')::time);
    end if;
  end loop;
  insert into horario_asignaciones (empresa_id, horario_id) values (p_empresa, v_horario);

  if (d->'incluir'->>'preguntas_salud')::boolean then
    n := 0;
    for x in select * from jsonb_array_elements(d->'preguntas_salud') loop
      n := n + 1;
      insert into preguntas_salud (empresa_id, orden, texto, tipo, opciones, alerta_si, es_apto)
      values (p_empresa, n, x->>'texto', x->>'tipo',
              case when x ? 'opciones' then array(select jsonb_array_elements_text(x->'opciones')) end,
              nullif(x->>'alerta_si', ''), coalesce((x->>'es_apto')::boolean, false));
    end loop;
  end if;
  if (d->'incluir'->>'preoperacional')::boolean then
    n := 0;
    for x in select * from jsonb_array_elements(d->'preoperacional') loop
      n := n + 1;
      insert into items_preoperacional (empresa_id, orden, texto, aplica, automatico)
      values (p_empresa, n, x->>'texto', array(select jsonb_array_elements_text(x->'aplica')), x->>'automatico');
    end loop;
  end if;
  if (d->'incluir'->>'pausas')::boolean then
    n := 0;
    for x in select * from jsonb_array_elements(d->'pausas') loop
      n := n + 1;
      insert into tipos_pausa (empresa_id, orden, clave, clase, texto, icono, unidad, minutos, veces_por_jornada,
                               bolsa_min, es_pausa_activa)
      values (p_empresa, n, x->>'clave', 'descanso', x->>'texto', x->>'icono', x->>'unidad', (x->>'minutos')::int,
              (x->>'veces')::int, (x->>'bolsa_min')::int, coalesce((x->>'es_pausa_activa')::boolean, false));
    end loop;
  end if;
  if (d->'incluir'->>'tipos_actividad')::boolean then
    n := 100;
    for x in select * from jsonb_array_elements(d->'tipos_actividad') loop
      n := n + 1;
      insert into tipos_pausa (empresa_id, orden, clave, clase, texto, icono, minutos)
      values (p_empresa, n, x->>'clave', 'actividad', x->>'texto', x->>'icono', null);
    end loop;
  end if;
end $$;

create or replace function paquete_base_al_crear() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform aplicar_paquete_base(new.id);
  return new;
end $$;
create trigger trg_paquete_base after insert on empresas
  for each row execute function paquete_base_al_crear();
