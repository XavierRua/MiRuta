import { useMemo } from 'react';
import { api } from '../services/api';
import { useConfig } from '../context/ConfigContext';
import { useProgramacion } from '../context/ProgramacionContext';
import { usePermisos } from '../context/PermisosContext';
import { useNovedades } from '../context/NovedadesContext';
import { useEmpresa } from './useEmpresa';
import { generarVisitas } from '../utils/visitas';

// Alertas que solo ven los perfiles con su permiso
export const PERMISO_ALERTA = {
  llegada_tarde: 'web.alertas.llegadaTarde',
  bateria_baja: 'web.alertas.bateriaBaja',
  sin_conexion: 'web.alertas.sinConexion',
};

// Gravedad de cada tipo: crítica (atender ya), atención, informativa (no hay que atenderla)
export const GRAVEDADES = {
  critica: { texto: 'Críticas', clase: 'danger', orden: 0 },
  atencion: { texto: 'Atención', clase: 'warn', orden: 1 },
  informativa: { texto: 'Informativas', clase: 'info', orden: 2 },
};
const CRITICAS = new Set([
  'salud_no_apto',
  'incidente',
  'apagado_usuario',
  'exceso_velocidad',
  'intento_otro_celular',
  'ubicacion_falsa',
  'preoperacional_falla',
  'pin_bloqueado',
  'salida_area',
  'no_reporto',
]);
const INFORMATIVAS = new Set([
  'horas_extra_inicio',
  'horas_extra_fin',
  'documento_por_vencer',
  'gps_apagado_manual',
  'reporte_recibido',
]);
export const gravedadDe = (tipo) =>
  CRITICAS.has(tipo) ? 'critica' : INFORMATIVAS.has(tipo) ? 'informativa' : 'atencion';

// Momento de la alerta (fecha + hora) para ordenar y medir el tiempo de atención
export const momentoAlerta = (a) => {
  const d = new Date(a.fecha);
  const [h, m] = a.hora.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
};

const hoyInicio = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

// Todas las alertas que esta persona puede ver, con su estado de atención:
//   abierta (nadie la ha visto) · vista (alguien la abrió) · cerrada (atendida, con comentario) · informativa
// Respeta los permisos de cada tipo y las zonas a cargo (solo alertas de los trabajadores que ve).
export function useAlertas({ desde = hoyInicio(), hasta = hoyInicio() } = {}) {
  const { indicadores } = useConfig();
  const { programaciones } = useProgramacion();
  const { trabajadores } = useEmpresa();
  const { puede } = usePermisos();
  const { estadosAlertas } = useNovedades();
  const clave = `${desde.toDateString()}|${hasta.toDateString()}`;

  const base = useMemo(() => {
    // Salidas del área asignada (con GPS real las crea el servidor, ver 0009)
    const salidas = generarVisitas(
      programaciones,
      trabajadores.map((t) => t.id),
      desde,
      hasta,
    ).flatMap((v) => {
      const t = trabajadores.find((x) => x.id === v.trabajadorId);
      const fecha = new Date(v.fecha ?? desde);
      fecha.setHours(0, 0, 0, 0);
      return v.alertasSalida.map((a, i) => ({
        id: `sal-${v.id}-${i}`,
        tipo: 'salida_area',
        trabajador: `${t.nombres} ${t.apellidos}`,
        mensaje: `Salió de "${v.titulo}" (su única visita del día) a las ${a.hora} · ${a.lat.toFixed(5)}, ${a.lng.toFixed(5)}`,
        hora: a.hora,
        fecha,
        estado: 'abierta',
      }));
    });
    return [...salidas, ...api.getAlertasRango(indicadores.limiteVelocidad, desde, hasta)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, programaciones, trabajadores, indicadores.limiteVelocidad]);

  return (
    base
      .filter((a) => !PERMISO_ALERTA[a.tipo] || puede(PERMISO_ALERTA[a.tipo]))
      .map((a) => {
        const t = trabajadores.find((x) => `${x.nombres} ${x.apellidos}` === a.trabajador);
        return { ...a, t };
      })
      // Zonas a cargo: si la alerta es de un trabajador, debe ser uno de los que esta persona ve
      .filter((a) => !a.trabajador || a.t)
      .map((a) => {
        const gravedad = gravedadDe(a.tipo);
        const e = estadosAlertas[a.id];
        const estado = e?.estado ?? (gravedad === 'informativa' ? 'informativa' : a.estado);
        return { ...a, ...e, estado, gravedad, trabajadorId: a.t?.id, momento: momentoAlerta(a) };
      })
      .sort((a, b) => b.momento - a.momento)
  );
}

// Alertas de hoy sin atender (abiertas o vistas, sin las informativas): para el menú y el mapa
export function useAlertasSinAtender() {
  return useAlertas().filter((a) => a.estado === 'abierta' || a.estado === 'vista');
}
