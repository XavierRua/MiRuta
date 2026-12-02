// Catálogo de permisos ("interruptores"). Cada función tiene su clave. El administrador de la empresa crea
// perfiles y les enciende permisos; cada persona tiene UN solo perfil, que puede tener permisos de la app (lo que
// ve y hace en el celular) y de la web. Con Supabase: permisos_catalogo, perfiles_empresa y perfil_permisos (0018).
//
// Niveles que no son perfiles:
//   · Administrador de la aplicación (dueño de MiRuta): crea empresas, planes y pagos; puede entrar a cualquier
//     empresa (queda en la bitácora).
//   · Administrador de la empresa: siempre lo tiene todo dentro de su empresa.

export const PERMISOS_WEB = {
  'web.configuracion.general': { grupo: 'Configuración', texto: 'Velocidad, eficiencia y geocercas' },
  'web.formularios.configurar': { grupo: 'Configuración', texto: 'Preguntas de salud y preoperacional' },
  'web.pausas.configurar': { grupo: 'Configuración', texto: 'Configurar los tiempos de las pausas' },
  'web.actividades.autorizar': {
    grupo: 'Pausas',
    texto: 'Habilitar actividades autorizadas (capacitación, reunión, cita médica…)',
  },
  'web.salud.verRespuestas': { grupo: 'Novedades', texto: 'Ver las respuestas del estado de salud' },
  'web.preoperacional.ver': { grupo: 'Novedades', texto: 'Ver los preoperacionales' },
  'web.pausas.ver': { grupo: 'Novedades', texto: 'Ver las pausas y sus informes' },
  'web.incidentes.ver': { grupo: 'Novedades', texto: 'Ver y atender incidentes' },
  'web.gps.apagar': { grupo: 'Novedades', texto: 'Apagar manualmente el GPS de un trabajador' },
  'web.mensajes.enviar': {
    grupo: 'Mapa en vivo',
    texto: 'Enviar mensajes rápidos a los trabajadores desde el mapa (les llegan a la app)',
  },
  'web.ausentismo.ver': { grupo: 'Novedades', texto: 'Ver y descargar informes de ausentismo' },
  'web.reportes.excluirHoras': { grupo: 'Reportes', texto: 'Excluir horas de reporte (capacitaciones)' },
  'web.notificaciones.ver': {
    grupo: 'Novedades',
    texto: 'Ver las notificaciones enviadas a los trabajadores y si las leyeron',
  },
  'web.ingresos.ver': {
    grupo: 'Novedades',
    texto: 'Ver los ingresos a la app y la batería de los trabajadores (llegada tarde, PIN incorrecto…)',
  },
  'web.perfiles.gestionar': { grupo: 'Perfiles', texto: 'Crear perfiles, asignarles permisos y asignar personas' },
  'web.bitacora.ver': { grupo: 'Bitácora', texto: 'Ver la bitácora de cambios (quién hizo qué y cuándo)' },
  'web.reportes.aceptarFueraPlazo': {
    grupo: 'Reportes',
    texto: 'Aceptar reportes que llegaron fuera de plazo (sin conexión)',
  },
  // Alertas: quién las recibe se decide por permiso, no por el nombre del perfil
  'web.alertas.llegadaTarde': { grupo: 'Alertas', texto: 'Recibir la alerta de llegada tarde' },
  'web.alertas.bateriaBaja': { grupo: 'Alertas', texto: 'Recibir la alerta de batería baja' },
  'web.alertas.sinConexion': { grupo: 'Alertas', texto: 'Recibir la alerta de celular sin conexión' },
  'web.alertas.atender': { grupo: 'Alertas', texto: 'Atender (cerrar) alertas con un comentario' },
  'web.alertas.correoCriticas': {
    grupo: 'Alertas',
    texto: 'Recibir por correo las alertas críticas de sus trabajadores',
  },
};

// Permisos de la app del trabajador (los mismos de apps/mobile/src/config/permisos.js)
export const PERMISOS_APP = {
  'jornada.indicador.recorrido': { grupo: 'Jornada', texto: 'Ver el recorrido del día en vehículo (km)' },
  'jornada.indicador.visitas': { grupo: 'Jornada', texto: 'Ver el indicador de visitas del día' },
  'jornada.indicador.eficiencia': { grupo: 'Jornada', texto: 'Ver el indicador de eficiencia del día' },
  'jornada.indicador.velocidad': { grupo: 'Jornada', texto: 'Ver la velocidad actual y el resumen de velocidad' },
  'reportes.enviar': { grupo: 'Reportes', texto: 'Enviar el reporte de actividad de cada hora' },
  'reportes.verDia': { grupo: 'Reportes', texto: 'Ver sus reportes del día' },
  'horasExtra.usar': { grupo: 'Horas extras', texto: 'Iniciar y finalizar horas extras' },
  'visitas.ver': { grupo: 'Visitas', texto: 'Ver sus visitas de hoy y su detalle' },
  'visitas.verTodasMapa': { grupo: 'Visitas', texto: 'Ver todas las visitas del día en un mapa' },
  'visitas.verUbicacion': { grupo: 'Visitas', texto: 'Ver la ubicación de una visita, su geocerca y la distancia' },
  'visitas.comoLlegar': { grupo: 'Visitas', texto: 'Abrir la ruta en Google Maps o Waze' },
  'salud.reportar': {
    grupo: 'Inicio de jornada',
    texto: 'Reporte de estado de salud al iniciar y al terminar la jornada',
  },
  'preoperacional.diligenciar': {
    grupo: 'Inicio de jornada',
    texto: 'Preoperacional del vehículo al iniciar la jornada',
  },
  'perfil.picoPlaca.editar': {
    grupo: 'Inicio de jornada',
    texto: 'Configurar los días de pico y placa de su vehículo',
  },
  'pausas.usar': { grupo: 'Pausas', texto: 'Marcar pausas y descansos (con alarma al terminar)' },
  'incidentes.reportar': { grupo: 'Incidentes', texto: 'Reportar incidentes durante la jornada' },
  'desplazamiento.ver': {
    grupo: 'Desplazamiento',
    texto: 'Ver si se desplaza a pie, en vehículo o está quieto (mapa, km y tiempos)',
  },
  'historial.filtro.horasExtra': { grupo: 'Historial', texto: 'Filtro de horas extras del período' },
  'historial.filtro.km': { grupo: 'Historial', texto: 'Filtro de kilometraje del período' },
  'historial.filtro.eficiencia': { grupo: 'Historial', texto: 'Filtro de eficiencia del período' },
  'historial.filtro.excesos': { grupo: 'Historial', texto: 'Filtro de excesos de velocidad del período' },
  'historial.visitas': { grupo: 'Historial', texto: 'Ver el cumplimiento de visitas en el historial' },
  'historial.ingresos': { grupo: 'Historial', texto: 'Ver sus ingresos a la app y la batería de cada día' },
  'historial.reportes': { grupo: 'Historial', texto: 'Ver los reportes de días anteriores' },
  'perfil.vehiculo.ver': { grupo: 'Mi perfil', texto: 'Ver su vehículo y los documentos del vehículo' },
  'documentos.vehiculo.actualizar': {
    grupo: 'Mi perfil',
    texto: 'Actualizar los documentos del vehículo al renovarlos',
  },
  'documentos.adicionales.ver': {
    grupo: 'Mi perfil',
    texto: 'Ver sus documentos adicionales (ARL, planilla, certificados, exámenes)',
  },
  'perfil.horario.ver': { grupo: 'Mi perfil', texto: 'Ver su horario' },
  'perfil.datos.ver': { grupo: 'Mi perfil', texto: 'Ver sus datos personales' },
  'perfil.solicitarEliminacion': { grupo: 'Menú → Seguridad', texto: 'Solicitar la eliminación de su cuenta' },
  'actividades.usar': {
    grupo: 'Pausas',
    texto: 'Iniciar las actividades autorizadas que le habiliten (capacitación, reunión, cita médica…)',
  },
  'notificaciones.ver': { grupo: 'Encabezado', texto: 'Campana de notificaciones con la lista de avisos' },
  'seguridad.cambiarPin': { grupo: 'Menú → Seguridad', texto: 'Cambiar su contraseña (PIN)' },
};

const NOVEDADES = [
  'web.salud.verRespuestas',
  'web.preoperacional.ver',
  'web.pausas.ver',
  'web.incidentes.ver',
  'web.gps.apagar',
  'web.ausentismo.ver',
  'web.notificaciones.ver',
  'web.ingresos.ver',
];

// Plantillas con las que arranca cada empresa (las puede copiar, cambiar o borrar)
export const PLANTILLAS = [
  {
    id: 'sgsst',
    nombre: 'SG-SST',
    descripcion: 'Seguridad y salud en el trabajo: salud, incidentes, pausas y ausentismo',
    permisos: [
      ...NOVEDADES,
      'web.pausas.configurar',
      'web.actividades.autorizar',
      'web.alertas.llegadaTarde',
      'web.alertas.bateriaBaja',
    ],
  },
  {
    id: 'trabajador',
    nombre: 'Trabajador',
    descripcion: 'Usa la app en el celular: jornada, reportes, visitas, pausas e historial',
    permisos: Object.keys(PERMISOS_APP),
  },
];

// Para la pantalla de perfiles: los permisos agrupados ({ App: { Jornada: [claves] }, Web: { … } })
export function catalogoAgrupado() {
  const agrupar = (catalogo) =>
    Object.entries(catalogo).reduce((g, [clave, p]) => {
      (g[p.grupo] ??= []).push(clave);
      return g;
    }, {});
  return { 'En el celular (app)': agrupar(PERMISOS_APP), 'En la web': agrupar(PERMISOS_WEB) };
}

export const textoPermiso = (clave) => (PERMISOS_WEB[clave] ?? PERMISOS_APP[clave])?.texto ?? clave;
