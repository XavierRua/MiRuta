// Valores por defecto de los indicadores. El administrador los cambia en "Configuración".
export const INDICADORES_DEFECTO = {
  limiteVelocidad: 60, // km/h
  eficienciaVerde: 90, // % o más → verde
  eficienciaNaranja: 70, // % o más (y menos que verde) → naranja; por debajo → rojo
  toleranciaSalidaMin: 3, // minutos fuera de la geocerca de una visita antes de registrar la salida y alertar
  toleranciaLlegadaMin: 10, // primer ingreso del día más de N min después del inicio del horario → llegada tarde
  bateriaBajaPct: 20, // por debajo de este nivel (y sin cargar) se avisa al trabajador y se crea la alerta
  alertaSinConexionMin: 60, // dentro del horario, tantos minutos sin que el celular envíe nada → alerta
  plazoSinConexion: 'mismo_dia', // cuánto se esperan los datos sin conexión: mismo_dia | 24 | 48 | 72 (horas)
};

// Opciones del plazo para esperar los datos de un celular sin conexión
export const PLAZOS_SIN_CONEXION = [
  ['mismo_dia', 'El mismo día (hasta las 11:59 p. m.)'],
  ['24', '24 horas'],
  ['48', '48 horas'],
  ['72', '72 horas'],
];
