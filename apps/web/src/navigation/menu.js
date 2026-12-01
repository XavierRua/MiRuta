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

// Opciones del menú lateral
export const menu = [
  // Solo el administrador de la aplicación: empresas, planes y pagos
  { id: 'empresas', texto: 'Empresas y planes', Icono: FiBriefcase, soloPlataforma: true },
  { id: 'mapa', texto: 'Mapa en vivo', Icono: FiMap },
  { id: 'trabajadores', texto: 'Trabajadores', Icono: FiUsers },
  { id: 'vehiculos', texto: 'Vehículos', Icono: FiTruck },
  { id: 'programacion', texto: 'Programación', Icono: FiNavigation2 },
  { id: 'geocercas', texto: 'Geocercas', Icono: FiTarget },
  { id: 'historial', texto: 'Historial y km', Icono: FiClock },
  { id: 'reportes', texto: 'Reportes de actividad', Icono: FiClipboard },
  { id: 'desempeno', texto: 'Desempeño', Icono: FiTrendingUp },
  { id: 'horasExtra', texto: 'Horas extras', Icono: FiMoon },
  {
    id: 'actividades',
    texto: 'Actividades autorizadas',
    Icono: FiCheckSquare,
    permisos: ['web.actividades.autorizar'],
  },
  {
    id: 'novedades',
    texto: 'Novedades y ausentismo',
    Icono: FiActivity,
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
  { id: 'alertas', texto: 'Alertas', Icono: FiBell },
  { id: 'horarios', texto: 'Horarios', Icono: FiCalendar },
  { id: 'perfiles', texto: 'Perfiles y permisos', Icono: FiShield, permisos: ['web.perfiles.gestionar'] },
  { id: 'bitacora', texto: 'Bitácora', Icono: FiBookOpen, permisos: ['web.bitacora.ver'] },
  // Administrador de la empresa: datos, documentos, administrador y plan de su cuenta
  { id: 'miEmpresa', texto: 'Mi empresa', Icono: FiHome, soloAdministrador: true },
  {
    id: 'configuracion',
    texto: 'Configuración',
    Icono: FiSettings,
    // Se ve si el perfil puede configurar al menos una parte
    permisos: ['web.configuracion.general', 'web.formularios.configurar', 'web.pausas.configurar'],
  },
];
