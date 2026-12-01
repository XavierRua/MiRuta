import {
  FiMap,
  FiUsers,
  FiTruck,
  FiTarget,
  FiClock,
  FiBell,
  FiCalendar,
  FiClipboard,
  FiTrendingUp,
  FiSettings,
  FiMoon,
  FiNavigation2,
  FiActivity,
  FiCheckSquare,
  FiBriefcase,
  FiShield,
  FiBookOpen,
  FiHome,
} from 'react-icons/fi';

// Grupos del menú lateral (en este orden). Si un perfil no ve ninguna opción de un grupo, el título no aparece.
export const GRUPOS_MENU = [
  ['dia', 'Día a día'],
  ['informes', 'Informes'],
  ['personal', 'Personal y flota'],
  ['administracion', 'Administración'],
];

// Opciones del menú lateral, en el orden en que se muestran dentro de cada grupo
export const menu = [
  // Solo el administrador de la aplicación: empresas, planes y pagos (bloque morado aparte)
  { id: 'empresas', texto: 'Empresas y planes', Icono: FiBriefcase, soloPlataforma: true },
  // Día a día: lo que se mira todo el día
  { id: 'mapa', texto: 'Mapa en vivo', Icono: FiMap, grupo: 'dia' },
  { id: 'alertas', texto: 'Alertas', Icono: FiBell, grupo: 'dia' },
  { id: 'programacion', texto: 'Programación', Icono: FiNavigation2, grupo: 'dia' },
  {
    id: 'actividades',
    texto: 'Actividades autorizadas',
    Icono: FiCheckSquare,
    grupo: 'dia',
    permisos: ['web.actividades.autorizar'],
  },
  // Informes: lo que se consulta y se descarga
  { id: 'reportes', texto: 'Reportes de actividad', Icono: FiClipboard, grupo: 'informes' },
  { id: 'historial', texto: 'Historial y km', Icono: FiClock, grupo: 'informes' },
  { id: 'desempeno', texto: 'Desempeño', Icono: FiTrendingUp, grupo: 'informes' },
  { id: 'horasExtra', texto: 'Horas extras', Icono: FiMoon, grupo: 'informes' },
  {
    id: 'novedades',
    texto: 'Novedades y ausentismo',
    Icono: FiActivity,
    grupo: 'informes',
    permisos: [
      'web.salud.verRespuestas',
      'web.preoperacional.ver',
      'web.pausas.ver',
      'web.incidentes.ver',
      'web.ausentismo.ver',
      'web.notificaciones.ver',
      'web.ingresos.ver',
    ],
  },
  // Personal y flota: se configura una vez y se actualiza de vez en cuando
  { id: 'trabajadores', texto: 'Trabajadores', Icono: FiUsers, grupo: 'personal' },
  { id: 'vehiculos', texto: 'Vehículos', Icono: FiTruck, grupo: 'personal' },
  { id: 'horarios', texto: 'Horarios', Icono: FiCalendar, grupo: 'personal' },
  { id: 'geocercas', texto: 'Geocercas', Icono: FiTarget, grupo: 'personal' },
  // Administración de la empresa
  {
    id: 'perfiles',
    texto: 'Perfiles y permisos',
    Icono: FiShield,
    grupo: 'administracion',
    permisos: ['web.perfiles.gestionar'],
  },
  {
    id: 'configuracion',
    texto: 'Configuración',
    Icono: FiSettings,
    grupo: 'administracion',
    // Se ve si el perfil puede configurar al menos una parte
    permisos: ['web.configuracion.general', 'web.formularios.configurar', 'web.pausas.configurar'],
  },
  { id: 'bitacora', texto: 'Bitácora', Icono: FiBookOpen, grupo: 'administracion', permisos: ['web.bitacora.ver'] },
  // Datos, documentos, administrador y plan de la cuenta de la empresa
  { id: 'miEmpresa', texto: 'Mi empresa', Icono: FiHome, grupo: 'administracion', soloAdministrador: true },
];
