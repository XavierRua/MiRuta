import { useState } from 'react';
import { FiCheck, FiRotateCcw } from 'react-icons/fi';
import { CONTENIDO_FORMULARIOS, NOMBRES_INCLUIR, PAQUETE_BASE_INICIAL } from '../../config/paqueteBase';
import { PLAZOS_SIN_CONEXION } from '../../config/indicadores';
import { usePlataforma } from '../../context/PlataformaContext';
import { useSesion } from '../../context/SesionContext';
import { useBitacora } from '../../context/BitacoraContext';

const DIAS = [
  ['semana', 'Lunes a viernes'],
  ['sabado', 'Sábado'],
  ['domingo', 'Domingo'],
];
const INDICADORES = [
  ['limiteVelocidad', 'Límite de velocidad', 'km/h'],
  ['eficienciaVerde', 'Eficiencia en verde desde', '%'],
  ['eficienciaNaranja', 'Eficiencia en naranja desde', '%'],
  ['toleranciaLlegadaMin', 'Tolerancia de llegada', 'min'],
  ['toleranciaSalidaMin', 'Tolerancia de salida de una visita', 'min'],
  ['bateriaBajaPct', 'Aviso de batería baja', '%'],
  ['alertaSinConexionMin', 'Alerta de celular sin conexión', 'min'],
];

// Configuración inicial que se copia a cada empresa nueva (horario, indicadores, formularios y pausas).
// No cambia las empresas que ya existen: cada una ajusta lo suyo en su Configuración.
export default function PaqueteBasePanel() {
  const { paqueteBase, guardarPaqueteBase } = usePlataforma();
  const { usuario } = useSesion();
  const { registrar } = useBitacora();
  const [p, setP] = useState(paqueteBase);
  const cambiado =
    JSON.stringify({ ...p, actualizadoEn: null, actualizadoPor: null }) !==
    JSON.stringify({ ...paqueteBase, actualizadoEn: null, actualizadoPor: null });

  const dia = (k, campo, valor) => setP({ ...p, horario: { ...p.horario, [k]: { ...p.horario[k], [campo]: valor } } });
  const indicador = (k, v) => setP({ ...p, indicadores: { ...p.indicadores, [k]: v } });
  const errores = [
    ...DIAS.filter(([k]) => p.horario[k].activo && p.horario[k].fin <= p.horario[k].inicio).map(
      ([, t]) => `${t}: la hora de fin debe ser después del inicio.`,
    ),
    Number(p.indicadores.eficienciaNaranja) >= Number(p.indicadores.eficienciaVerde) &&
      'La eficiencia en naranja debe ser menor que la de verde.',
  ].filter(Boolean);

  const guardar = () => {
    guardarPaqueteBase(p, usuario.nombre);
    registrar({
      accion: 'Cambió la configuración inicial de empresas nuevas',
      detalle: 'Paquete base (horario, indicadores, formularios y pausas)',
      empresa: null,
    });
  };

  return (
    <section className="panel paquete-base">
      <div className="panel-cab">
        <h2>Configuración inicial para empresas nuevas</h2>
        <div className="botones">
          <button className="btn" onClick={() => setP({ ...PAQUETE_BASE_INICIAL })}>
            <FiRotateCcw /> Valores de MiRuta
          </button>
          <button className="btn primario" disabled={!cambiado || errores.length > 0} onClick={guardar}>
            <FiCheck /> Guardar
          </button>
        </div>
      </div>
      <p className="nota">
        Esto se copia a cada empresa que crees desde ahora, para que arranque funcionando. No cambia las empresas que ya
        existen: cada una lo ajusta después en su Configuración.
        {paqueteBase.actualizadoEn &&
          ` Última modificación: ${new Date(paqueteBase.actualizadoEn).toLocaleString('es-CO')} (${paqueteBase.actualizadoPor}).`}
      </p>

      <h3 className="subtitulo">Horario base (para toda la empresa)</h3>
      <div className="dias-paquete">
        {DIAS.map(([k, t]) => (
          <div key={k} className={`dia-paquete ${p.horario[k].activo ? '' : 'fila-apagada'}`}>
            <label className="check">
              <input
                type="checkbox"
                checked={p.horario[k].activo}
                onChange={(e) => dia(k, 'activo', e.target.checked)}
              />{' '}
              <strong>{t}</strong>
            </label>
            <input
              type="time"
              value={p.horario[k].inicio}
              disabled={!p.horario[k].activo}
              onChange={(e) => dia(k, 'inicio', e.target.value)}
            />
            <span>a</span>
            <input
              type="time"
              value={p.horario[k].fin}
              disabled={!p.horario[k].activo}
              onChange={(e) => dia(k, 'fin', e.target.value)}
            />
          </div>
        ))}
      </div>

      <h3 className="subtitulo">Indicadores y alertas</h3>
      <div className="grid-4">
        {INDICADORES.map(([k, t, u]) => (
          <label key={k}>
            {t} ({u})
            <input
              type="number"
              min={0}
              value={p.indicadores[k]}
              onChange={(e) => indicador(k, Number(e.target.value))}
            />
          </label>
        ))}
        <label>
          Plazo para reportes sin señal
          <select
            value={p.indicadores.plazoSinConexion}
            onChange={(e) => indicador('plazoSinConexion', e.target.value)}
          >
            {PLAZOS_SIN_CONEXION.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>

      <h3 className="subtitulo">Formularios y pausas que se copian</h3>
      <div className="incluir-paquete">
        {Object.entries(NOMBRES_INCLUIR).map(([k, t]) => (
          <div key={k} className={`incluir ${p.incluir[k] ? '' : 'fila-apagada'}`}>
            <label className="check">
              <input
                type="checkbox"
                checked={p.incluir[k]}
                onChange={(e) => setP({ ...p, incluir: { ...p.incluir, [k]: e.target.checked } })}
              />{' '}
              <strong>{t}</strong>
            </label>
            <small>{CONTENIDO_FORMULARIOS[k].join(' · ')}</small>
          </div>
        ))}
      </div>
      <small className="nota">
        Los textos de los formularios y las pausas son los de MiRuta; cada empresa los cambia en su Configuración.
      </small>
      {errores.length > 0 && <div className="aviso error">{errores.join(' ')}</div>}
    </section>
  );
}
