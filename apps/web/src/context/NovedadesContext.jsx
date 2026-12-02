import { createContext, useContext, useState } from 'react';
import { useBitacora } from './BitacoraContext';
import { useSesion } from './SesionContext';
import { api } from '../services/api';
import { FORMULARIOS_DEFECTO, normalizarPausas } from '../config/formularios';
import { usePlataforma } from './PlataformaContext';

const NovedadesContext = createContext(null);
const leer = (clave, defecto) => {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? 'null') ?? defecto;
  } catch {
    return defecto;
  }
};
const escribir = (clave, valor) => {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // sin almacenamiento: queda solo mientras la página esté abierta
  }
};

// Configuración de formularios, GPS apagados manualmente y horas de reporte excluidas.
// En la demo se guarda en el navegador; con Supabase, en las tablas de la migración 0014.
export function NovedadesProvider({ children }) {
  // Formularios y pausas de cada empresa (empresaId → configuración). Una empresa nueva arranca con lo que
  // incluya su configuración inicial (paquete base); las de ejemplo, con los valores de MiRuta.
  const { empresaId: empresaActual } = useSesion();
  const { empresas } = usePlataforma();
  const [formulariosPorEmpresa, setFormulariosPorEmpresa] = useState(() => leer('miruta.formularios.porEmpresa', {}));
  const inicialDe = (id) => {
    const incluir = empresas.find((e) => e.id === id)?.configInicial?.incluir;
    if (!incluir) return FORMULARIOS_DEFECTO;
    return {
      ...FORMULARIOS_DEFECTO,
      preguntasSalud: incluir.preguntasSalud ? FORMULARIOS_DEFECTO.preguntasSalud : [],
      itemsPreoperacional: incluir.preoperacional ? FORMULARIOS_DEFECTO.itemsPreoperacional : [],
      descansos: incluir.pausas ? FORMULARIOS_DEFECTO.descansos : [],
      tiposActividad: incluir.tiposActividad ? FORMULARIOS_DEFECTO.tiposActividad : [],
    };
  };
  const formularios = normalizarPausas({
    ...inicialDe(empresaActual),
    ...normalizarPausas(formulariosPorEmpresa[empresaActual] ?? {}),
  });
  // Actividades autorizadas: habilitadas a un trabajador para una fecha (capacitación, reunión, cita médica…)
  const [actividades, setActividades] = useState(() => leer('miruta.actividades', null) ?? actividadesEjemplo());
  const [apagados, setApagados] = useState(() => leer('miruta.apagados', []));
  const [exclusiones, setExclusiones] = useState(() => leer('miruta.exclusiones', []));
  // Mensajes rápidos enviados desde el Mapa en vivo (uno por trabajador, con la hora en que lo leyó)
  const [mensajes, setMensajes] = useState(() => leer('miruta.mensajes', []));
  // Atención de alertas: { [idAlerta]: { estado: 'vista'|'cerrada', vistaPor, vistaEn, cerradaPor, cerradaEn, comentario } }
  const [estadosAlertas, setEstadosAlertas] = useState(() => leer('miruta.alertas.estados', {}));

  const guardarFormularios = (f) => {
    const todos = { ...formulariosPorEmpresa, [empresaActual]: f };
    setFormulariosPorEmpresa(todos);
    escribir('miruta.formularios.porEmpresa', todos);
  };
  // Guarda solo una parte (p. ej. las pausas) sin tocar lo demás: cada parte tiene su propio permiso
  const guardarParte = (cambio) => guardarFormularios({ ...formularios, ...cambio });
  // Apagar el GPS de un trabajador: comentario obligatorio; queda quién, cuándo y por qué
  // Cada cambio queda en la bitácora (quién, cuándo, qué)
  const { registrar } = useBitacora();
  const { empresaId } = useSesion();
  const nombre = (id) => {
    const t = api.getTrabajadores(empresaId).find((x) => x.id === id);
    return t ? `${t.nombres} ${t.apellidos}` : id;
  };

  const apagarGps = (registro) => {
    const nuevos = [{ id: `ap-${Date.now()}`, hora: new Date().toISOString(), ...registro }, ...apagados];
    setApagados(nuevos);
    escribir('miruta.apagados', nuevos);
    registrar({ accion: 'Apagó el GPS', detalle: `${nombre(registro.trabajadorId)} · ${registro.motivo}` });
  };
  // Mensaje rápido a uno o varios trabajadores: les llega a la campana de la app (y como notificación).
  // Con Supabase: enviar_mensaje_rapido (0026), que guarda una notificación por trabajador y la empuja al celular.
  const enviarMensaje = ({ trabajadorIds, texto, por, reenvioDe = null }) => {
    const hora = new Date().toISOString();
    const envio = `env-${Date.now()}`; // agrupa los de un mismo envío (para "Mensajes enviados")
    const nuevos = trabajadorIds.map((trabajadorId, i) => ({
      id: `msg-${Date.now()}-${i}`,
      envio,
      reenvioDe,
      trabajadorId,
      texto,
      por,
      hora,
      leidaEn: null,
    }));
    const todos = [...nuevos, ...mensajes];
    setMensajes(todos);
    escribir('miruta.mensajes', todos);
    registrar({
      accion: reenvioDe ? 'Reenvió un mensaje a quienes no lo habían leído' : 'Envió un mensaje rápido',
      detalle: `${trabajadorIds.map(nombre).join(', ')} · "${texto}"`,
    });
  };
  // Al abrir una alerta pasa a "vista" (si estaba abierta)
  const marcarAlertaVista = (alerta, por) => {
    if (estadosAlertas[alerta.id] || alerta.estado !== 'abierta') return;
    const todos = {
      ...estadosAlertas,
      [alerta.id]: { estado: 'vista', vistaPor: por, vistaEn: new Date().toISOString() },
    };
    setEstadosAlertas(todos);
    escribir('miruta.alertas.estados', todos);
  };
  // Atender (cerrar) una o varias alertas con el comentario de lo que se hizo. Queda en la bitácora.
  // Con Supabase: atender_alertas (0027).
  const atenderAlertas = (alertas, comentario, por) => {
    const ahora = new Date().toISOString();
    const todos = { ...estadosAlertas };
    for (const a of alertas)
      todos[a.id] = { ...todos[a.id], estado: 'cerrada', cerradaPor: por, cerradaEn: ahora, comentario };
    setEstadosAlertas(todos);
    escribir('miruta.alertas.estados', todos);
    registrar({
      accion: alertas.length === 1 ? 'Atendió una alerta' : `Atendió ${alertas.length} alertas`,
      detalle: alertas.map((a) => `${a.trabajador ?? ''} · ${a.mensaje}`).join(' | '),
      despues: comentario,
    });
  };
  // Demo: la app no está conectada, así que se simula que algunos lo leyeron (con Supabase llega solo)
  const simularLectura = (envio) => {
    const sinLeer = mensajes.filter((m) => (m.envio ?? m.hora) === envio && !m.leidaEn);
    const leen = new Set(sinLeer.slice(0, Math.max(1, Math.ceil(sinLeer.length / 2))).map((m) => m.id));
    let n = 0;
    const todos = mensajes.map((m) =>
      leen.has(m.id) ? { ...m, leidaEn: new Date(Date.now() + n++ * 60000).toISOString() } : m,
    );
    setMensajes(todos);
    escribir('miruta.mensajes', todos);
  };
  // Excluir horas de reporte (capacitaciones): no cuentan para la eficiencia
  const guardarExclusion = (ex) => {
    const nuevas = [{ id: `ex-${Date.now()}`, creadaEn: new Date().toISOString(), ...ex }, ...exclusiones];
    setExclusiones(nuevas);
    escribir('miruta.exclusiones', nuevas);
    registrar({
      accion: 'Excluyó horas de reporte',
      detalle: `${ex.fecha} · ${ex.desde}–${ex.hasta} · ${ex.motivo} · ${ex.trabajadores?.length ?? 0} trabajador(es)`,
    });
  };
  const quitarExclusion = (id) => {
    const ex = exclusiones.find((e) => e.id === id);
    const nuevas = exclusiones.filter((e) => e.id !== id);
    setExclusiones(nuevas);
    escribir('miruta.exclusiones', nuevas);
    if (ex)
      registrar({
        accion: 'Quitó una exclusión de horas',
        detalle: `${ex.fecha} · ${ex.desde}–${ex.hasta} · ${ex.motivo}`,
      });
  };
  // Habilitar una actividad (queda quién la autorizó) y cancelarla. Con Supabase: tabla actividades_autorizadas
  // (0016); al insertarla, el servidor envía la notificación con sonido al trabajador.
  // (Con actualización funcional: al habilitarla a varios trabajadores a la vez se guardan todas.)
  const actualizarActividades = (fn) =>
    setActividades((l) => {
      const lista = fn(l);
      escribir('miruta.actividades', lista);
      return lista;
    });
  const autorizarActividad = (a) => {
    actualizarActividades((l) => [
      {
        id: `aut-${Date.now()}-${a.trabajadorId}`,
        creadaEn: new Date().toISOString(),
        estado: 'habilitada',
        ...a,
      },
      ...l,
    ]);
    registrar({
      accion: 'Habilitó una actividad',
      detalle: `${nombre(a.trabajadorId)} · ${a.texto} · ${a.fecha} · ${a.modo === 'asignado' ? `${a.minutos} min` : 'tiempo libre'}`,
    });
  };
  const cancelarActividad = (id, por) => {
    const a = actividades.find((x) => x.id === id);
    actualizarActividades((l) =>
      l.map((x) =>
        x.id === id ? { ...x, estado: 'cancelada', canceladaPor: por, canceladaEn: new Date().toISOString() } : x,
      ),
    );
    if (a)
      registrar({ accion: 'Canceló una actividad', detalle: `${nombre(a.trabajadorId)} · ${a.texto} · ${a.fecha}` });
  };

  return (
    <NovedadesContext.Provider
      value={{
        formularios,
        guardarFormularios,
        guardarParte,
        apagados,
        apagarGps,
        mensajes,
        enviarMensaje,
        simularLectura,
        estadosAlertas,
        marcarAlertaVista,
        atenderAlertas,
        exclusiones,
        guardarExclusion,
        quitarExclusion,
        actividades,
        autorizarActividad,
        cancelarActividad,
      }}
    >
      {children}
    </NovedadesContext.Provider>
  );
}

export function useNovedades() {
  return useContext(NovedadesContext);
}

// Ejemplos para la demo: dos actividades habilitadas hoy para Carlos (las mismas que ve la app)
function actividadesEjemplo() {
  const hoy = new Date();
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  const creadaEn = new Date(hoy.setHours(7, 10, 0, 0)).toISOString();
  return [
    {
      id: 'aut-demo-1',
      trabajadorId: 't1',
      fecha,
      tipo: 'capacitacion',
      texto: 'Capacitación',
      icono: 'school',
      modo: 'asignado',
      minutos: 60,
      nota: 'Trabajo seguro en alturas',
      autorizadaPor: 'Laura Gómez (SST)',
      creadaEn,
      estado: 'habilitada',
    },
    {
      id: 'aut-demo-2',
      trabajadorId: 't1',
      fecha,
      tipo: 'reunion',
      texto: 'Reunión',
      icono: 'people',
      modo: 'libre',
      minutos: null,
      nota: 'Reunión de seguridad con el cliente',
      autorizadaPor: 'Jorge Pérez (Supervisor)',
      creadaEn,
      estado: 'habilitada',
    },
  ];
}
