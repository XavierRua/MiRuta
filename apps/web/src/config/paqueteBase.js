// Configuración inicial ("paquete base") que se copia a cada empresa nueva, para que arranque funcionando y no
// con todo vacío. La edita el administrador de la aplicación (Empresas y planes → Configuración inicial);
// después cada empresa la ajusta en su propia Configuración. Con Supabase: tabla paquete_base (0023).
import { INDICADORES_DEFECTO } from './indicadores';
import { FORMULARIOS_DEFECTO } from './formularios';

export const PAQUETE_BASE_INICIAL = {
  horario: {
    nombre: 'Horario base',
    semana: { activo: true, inicio: '07:00', fin: '17:00' }, // lunes a viernes
    sabado: { activo: true, inicio: '07:00', fin: '12:00' },
    domingo: { activo: false, inicio: '08:00', fin: '12:00' },
  },
  indicadores: { ...INDICADORES_DEFECTO },
  incluir: {
    preguntasSalud: true,
    preoperacional: true,
    pausas: true,
    tiposActividad: true,
  },
};

// Lo que se copia de cada formulario (los textos son los de config/formularios.js)
export const CONTENIDO_FORMULARIOS = {
  preguntasSalud: FORMULARIOS_DEFECTO.preguntasSalud.map((p) => p.texto),
  preoperacional: FORMULARIOS_DEFECTO.itemsPreoperacional.map((p) => p.texto),
  pausas: FORMULARIOS_DEFECTO.descansos.map(
    (p) => `${p.texto} (${p.duracion} ${p.unidad === 'h' ? (p.duracion === 1 ? 'hora' : 'horas') : 'min'})`,
  ),
  tiposActividad: FORMULARIOS_DEFECTO.tiposActividad.map((p) => p.texto),
};

export const NOMBRES_INCLUIR = {
  preguntasSalud: 'Preguntas de salud',
  preoperacional: 'Preoperacional del vehículo',
  pausas: 'Pausas (desayuno, almuerzo y pausa activa)',
  tiposActividad: 'Tipos de actividad autorizada',
};
