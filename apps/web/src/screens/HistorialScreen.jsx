import { useMemo, useState } from 'react';
import { FiDownload, FiAlertTriangle, FiCoffee, FiEye, FiFlag, FiLogIn } from 'react-icons/fi';
import { Permiso } from '../context/PermisosContext';
import VisitaDetalleModal from '../components/VisitaDetalleModal';
import FiltroHistorialAdmin from '../components/FiltroHistorialAdmin';
import LeyendaDesplazamiento from '../components/LeyendaDesplazamiento';
import { MODOS, emojiVehiculo, kmTexto, textoMin } from '../utils/desplazamiento';
import { FILTROS } from '../utils/filtrosHistorial';
import Mapa from '../components/Mapa';
import ChipEficiencia from '../components/ChipEficiencia';
import FiltroPeriodo, { periodoInicial } from '../components/FiltroPeriodo';
import { useConfig } from '../context/ConfigContext';
import { useProgramacion } from '../context/ProgramacionContext';
import { ESTADOS_VISITA, TIPOS, generarVisitas, textoPermanencia } from '../utils/visitas';
import { useEmpresa } from '../hooks/useEmpresa';
import { useSesion } from '../context/SesionContext';
import { api } from '../services/api';
import { aTextoFecha, deTextoFecha, validarRango } from '../utils/fechas';
import { generarNovedades } from '../utils/novedades';
import { useNovedades } from '../context/NovedadesContext';
import { textoDuracion } from '../config/formularios';

const fechaCorta = (d) => d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });

// Historial e indicadores de UN trabajador: km, velocidades, excesos y eficiencia por jornada
export default function HistorialScreen() {
  const { empresaId, trabajadores: lista } = useEmpresa();
  const { indicadores } = useConfig();
  // Desde el Mapa en vivo ("Ver recorrido de hoy") llega el trabajador y el período del día
  const { params } = useSesion();
  const [trab, setTrab] = useState(params?.trabajadorId ?? lista[0]?.id);
  const [filtro, setFiltro] = useState(periodoInicial(params?.periodo ?? 'Semana'));
  const [diaMapa, setDiaMapa] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [vista, setVista] = useState('jornadas'); // jornadas (lo de siempre) u otro filtro del período
  const todos = trab === 'todos'; // "Todos los trabajadores" (solo para los filtros)
  const t = lista.find((x) => x.id === trab) ?? lista[0];
  const error = validarRango(filtro.desde, filtro.hasta);
  const vehiculoTipo = api.getVehiculos(empresaId).find((v) => v.placa === t?.vehiculoPlaca)?.tipo;
  // Días de todos los trabajadores o del elegido, para los filtros
  const diasFiltro = useMemo(
    () =>
      error || vista === 'jornadas'
        ? []
        : api.getIndicadoresDiarios({
            empresaId,
            trabajadorId: todos ? '' : t?.id,
            desde: deTextoFecha(filtro.desde),
            hasta: deTextoFecha(filtro.hasta),
            limiteVelocidad: indicadores.limiteVelocidad,
          }),
    [empresaId, todos, t?.id, filtro, error, vista, indicadores.limiteVelocidad],
  );
  const periodoTexto =
    filtro.desde === filtro.hasta
      ? deTextoFecha(filtro.desde).toLocaleDateString('es-CO')
      : `${deTextoFecha(filtro.desde).toLocaleDateString('es-CO')} – ${deTextoFecha(filtro.hasta).toLocaleDateString('es-CO')}`;

  const dias = useMemo(
    () =>
      error || !t
        ? []
        : api.getIndicadoresDiarios({
            empresaId,
            trabajadorId: t.id,
            desde: deTextoFecha(filtro.desde),
            hasta: deTextoFecha(filtro.hasta),
            limiteVelocidad: indicadores.limiteVelocidad,
          }),
    [empresaId, t?.id, filtro, error, indicadores.limiteVelocidad],
  );
  const total = api.resumirIndicadores(dias)[0];
  // Visitas programadas por el administrador: cumplidas / programadas de cada día
  const { programaciones } = useProgramacion();
  // Registro de pausas y actividades autorizadas del trabajador (aparte de los reportes)
  const { formularios, actividades, apagados } = useNovedades();
  const novedadesPeriodo = useMemo(
    () =>
      error || !t
        ? { pausas: [], ingresos: [] }
        : generarNovedades([t], deTextoFecha(filtro.desde), deTextoFecha(filtro.hasta), apagados, [], {
            descansos: formularios.descansos,
            actividades,
            toleranciaLlegadaMin: indicadores.toleranciaLlegadaMin,
            bateriaBajaPct: indicadores.bateriaBajaPct,
          }),
    [t?.id, filtro, error, formularios, actividades, apagados, indicadores],
  );
  const pausasPeriodo = novedadesPeriodo.pausas;
  // Ingresos a la app por día: primer ingreso (con batería y llegada tarde), cuántos y avisos de batería baja
  const ingresosPorDia = useMemo(() => {
    const m = new Map();
    for (const x of novedadesPeriodo.ingresos) {
      const k = x.fecha.toDateString();
      const d = m.get(k) ?? { fecha: x.fecha, primero: null, ingresos: 0, pin: 0, baja: null };
      if (x.primero) d.primero = x;
      if (x.evento === 'Ingreso') d.ingresos += 1;
      if (x.evento === 'PIN incorrecto') d.pin += 1;
      if (x.evento === 'Batería baja') d.baja = x;
      m.set(k, d);
    }
    return [...m.values()];
  }, [novedadesPeriodo]);
  const descansoMin = pausasPeriodo.filter((p) => p.clase === 'Descanso').reduce((x, p) => x + p.minutos, 0);
  const visitasPeriodo = useMemo(
    () =>
      error || !t ? [] : generarVisitas(programaciones, [t.id], deTextoFecha(filtro.desde), deTextoFecha(filtro.hasta)),
    [programaciones, t?.id, filtro, error],
  );
  const visitasPorDia = useMemo(() => {
    const m = new Map();
    visitasPeriodo.forEach((v) => {
      const k = aTextoFecha(v.fecha);
      const c = m.get(k) ?? { total: 0, cumplidas: 0, alertas: 0 };
      c.total += 1;
      if (v.estado === 'cumplida') c.cumplidas += 1;
      c.alertas += v.alertasSalida.length;
      m.set(k, c);
    });
    return m;
  }, [visitasPeriodo]);
  const horasExtraTotal = dias.reduce((t, d) => t + (d.horasExtra?.horas ?? 0), 0);
  const excesos = dias.flatMap((d) => d.excesos.map((e) => ({ ...e, fecha: d.fecha })));

  return (
    <div className="pagina">
      <div className="barra">
        <select
          value={todos ? 'todos' : t?.id}
          onChange={(e) => {
            setTrab(e.target.value);
            if (e.target.value === 'todos' && vista === 'jornadas') setVista('km');
          }}
        >
          <option value="todos">Todos los trabajadores</option>
          {lista.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nombres} {x.apellidos}
            </option>
          ))}
        </select>
        <FiltroPeriodo valor={filtro} onCambiar={setFiltro} error={error} />
        {vista === 'jornadas' && (
          <button className="btn">
            <FiDownload /> Excel
          </button>
        )}
      </div>

      {/* Filtros del período */}
      <div className="segmentos filtros-historial">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            className={vista === f.id ? 'activo' : ''}
            disabled={f.id === 'jornadas' && todos}
            title={f.id === 'jornadas' && todos ? 'Elige un trabajador para ver sus jornadas' : ''}
            onClick={() => setVista(f.id)}
          >
            {f.texto}
          </button>
        ))}
      </div>

      {error ? (
        <div className="aviso error">{error}</div>
      ) : vista !== 'jornadas' ? (
        <FiltroHistorialAdmin
          tipo={vista}
          dias={diasFiltro}
          trabajadores={todos ? lista : [t]}
          persona={(id) => lista.find((x) => x.id === id)}
          todos={todos}
          periodoTexto={periodoTexto}
          limite={indicadores.limiteVelocidad}
        />
      ) : (
        <>
          <div className="kpis kpis-5">
            <div className="kpi">
              <span>Kilómetros</span>
              <strong>{total ? total.km.toLocaleString('es-CO') : 0} km</strong>
              <small>
                {total?.jornadas ?? 0} jornadas
                {horasExtraTotal > 0 && (
                  <span className="texto-morado">
                    {' '}
                    · {String(Math.round(horasExtraTotal * 10) / 10).replace('.', ',')} h extras
                  </span>
                )}
              </small>
            </div>
            <div className="kpi">
              <span>Velocidad promedio</span>
              <strong>{total?.velPromedio ?? 0} km/h</strong>
              <small>en movimiento</small>
            </div>
            <div className="kpi">
              <span>Velocidad máxima</span>
              <strong className={total?.velMax > indicadores.limiteVelocidad ? 'texto-danger' : ''}>
                {total?.velMax ?? 0} km/h
              </strong>
              <small>límite {indicadores.limiteVelocidad} km/h</small>
            </div>
            <div className="kpi">
              <span>Excesos de velocidad</span>
              <strong className={excesos.length ? 'texto-danger' : ''}>{excesos.length}</strong>
              <small>registrados</small>
            </div>
            <div className="kpi">
              <span>Eficiencia de reportes</span>
              <ChipEficiencia pct={total?.eficiencia ?? null} grande />
              <small>
                {total?.enviados ?? 0} de {total?.esperados ?? 0} a tiempo
              </small>
            </div>
          </div>

          <div className="hist-layout">
            <section className="panel">
              <h2>Jornadas</h2>
              <div className="tabla-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Km</th>
                      <th className="nowrap">{MODOS.a_pie.emoji} A pie</th>
                      <th className="nowrap">{emojiVehiculo(vehiculoTipo)} Vehículo</th>
                      <th>Vel. prom.</th>
                      <th>Vel. máx.</th>
                      <th>Excesos</th>
                      <th>Reportes</th>
                      <th>Eficiencia</th>
                      <th>Visitas</th>
                      <th>Horas extras</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dias.map((d) => (
                      <tr
                        key={d.fecha.toISOString()}
                        className={diaMapa === d ? 'fila-sel' : ''}
                        onClick={() => setDiaMapa(d)}
                      >
                        <td>
                          <strong>{fechaCorta(d.fecha)}</strong>
                        </td>
                        <td>{d.km.toFixed(1)}</td>
                        <td className="nowrap">
                          {d.desplazamiento ? (
                            <>
                              {kmTexto(d.desplazamiento.a_pie.km)}
                              <small className="bloque">{textoMin(d.desplazamiento.a_pie.min)}</small>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="nowrap">
                          {d.desplazamiento ? (
                            <>
                              {kmTexto(d.desplazamiento.vehiculo.km)}
                              <small className="bloque">{textoMin(d.desplazamiento.vehiculo.min)}</small>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>{d.velPromedio} km/h</td>
                        <td className={d.velMax > indicadores.limiteVelocidad ? 'texto-danger' : ''}>
                          {d.velMax} km/h
                        </td>
                        <td>{d.excesos.length ? <span className="chip danger">{d.excesos.length}</span> : '—'}</td>
                        <td>
                          {d.enviados}/{d.esperados}
                        </td>
                        <td>
                          <ChipEficiencia pct={d.eficiencia} />
                        </td>
                        <td>
                          {(() => {
                            const v = visitasPorDia.get(aTextoFecha(d.fecha));
                            return v ? (
                              <>
                                <span className={`chip ${v.cumplidas === v.total ? 'ok' : 'naranja'}`}>
                                  {v.cumplidas}/{v.total}
                                </span>
                                {v.alertas > 0 && (
                                  <span className="chip danger" title="Salidas del área asignada">
                                    <FiAlertTriangle /> {v.alertas}
                                  </span>
                                )}
                              </>
                            ) : (
                              '—'
                            );
                          })()}
                        </td>
                        <td>
                          {d.horasExtra ? (
                            <span
                              className="chip morado"
                              title={`${d.horasExtra.km} km · reportes ${d.horasExtra.enviados}/${d.horasExtra.esperados}`}
                            >
                              {String(d.horasExtra.horas).replace('.', ',')} h{!d.horasExtra.fin && ' · en curso'}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                    {dias.length === 0 && (
                      <tr>
                        <td colSpan={11} className="vacio">
                          No hay jornadas en este periodo.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel">
              <h2>
                <FiFlag /> Visitas programadas ({visitasPeriodo.length})
              </h2>
              {visitasPeriodo.length === 0 ? (
                <p className="nota">Sin visitas programadas en este periodo.</p>
              ) : (
                <ul className="lista-visitas">
                  {visitasPeriodo.map((v) => (
                    <li key={v.id}>
                      <span className={`chip ${TIPOS[v.tipo].clase}`}>{TIPOS[v.tipo].texto}</span>
                      <div>
                        <strong>
                          {fechaCorta(v.fecha)} · {v.titulo}
                        </strong>
                        <small className="bloque">
                          {v.periodos.length
                            ? v.periodos.map((x) => `${x.entrada}–${x.salida ?? 'dentro'}`).join(' · ')
                            : v.llegada
                              ? `${v.llegada}–${v.salida ?? 'en curso'}`
                              : `Estimada ${v.horaEstimada}`}
                          {v.permanenciaMin != null && ` · dentro ${textoPermanencia(v.permanenciaMin)}`}
                        </small>
                        {v.alertasSalida.map((a, i) => (
                          <small key={i} className="bloque texto-danger">
                            <FiAlertTriangle /> Salió del área a las {a.hora}
                          </small>
                        ))}
                      </div>
                      <span className={`chip ${ESTADOS_VISITA[v.estado].clase}`}>{ESTADOS_VISITA[v.estado].texto}</span>
                      {v.estado !== 'pendiente' && (
                        <button className="btn peq" onClick={() => setDetalle(v)}>
                          <FiEye />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <Permiso clave="web.ingresos.ver">
              <section className="panel">
                <h2>
                  <FiLogIn /> Ingresos a la app y batería
                </h2>
                {ingresosPorDia.length === 0 ? (
                  <p className="nota">Sin ingresos en este periodo.</p>
                ) : (
                  <ul className="lista-visitas">
                    {ingresosPorDia.map((d) => (
                      <li key={d.fecha.toDateString()}>
                        <span className={`chip ${d.primero?.minutosTarde ? 'warn' : 'ok'}`}>
                          {d.primero?.minutosTarde ? `${textoDuracion(d.primero.minutosTarde)} tarde` : 'A tiempo'}
                        </span>
                        <div>
                          <strong>
                            {fechaCorta(d.fecha)} · primer ingreso {d.primero?.hora ?? '—'}
                            {d.primero ? ` · 🔋 ${d.primero.bateria} %` : ''}
                          </strong>
                          <small className="bloque">
                            {d.ingresos} {d.ingresos === 1 ? 'ingreso' : 'ingresos'}
                            {d.pin ? ` · ${d.pin} PIN incorrecto` : ''}
                          </small>
                          {d.baja && (
                            <small className="bloque texto-danger">
                              Batería baja a las {d.baja.hora} ({d.baja.bateria} %)
                            </small>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </Permiso>

            <section className="panel">
              <h2>
                <FiCoffee /> Pausas y actividades ({pausasPeriodo.length})
              </h2>
              {pausasPeriodo.length === 0 ? (
                <p className="nota">Sin pausas en este periodo.</p>
              ) : (
                <>
                  <p className="nota">
                    Descanso total: <strong>{textoDuracion(descansoMin)}</strong> · Actividades autorizadas:{' '}
                    <strong>
                      {textoDuracion(
                        pausasPeriodo.filter((p) => p.clase !== 'Descanso').reduce((x, p) => x + p.minutos, 0),
                      )}
                    </strong>
                  </p>
                  <ul className="lista-visitas">
                    {pausasPeriodo.slice(0, 60).map((p, i) => (
                      <li key={i}>
                        <span className={`chip ${p.clase === 'Descanso' ? 'morado' : 'info'}`}>{p.clase}</span>
                        <div>
                          <strong>
                            {fechaCorta(p.fecha)} · {p.tipo}
                          </strong>
                          <small className="bloque">
                            {p.inicio}–{p.fin} · {textoDuracion(p.minutos)}
                            {p.autorizo !== '—' && ` · autorizó ${p.autorizo}`}
                          </small>
                          {p.exceso > 0 && <small className="bloque texto-danger">Excedió {p.exceso} min</small>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className="panel">
              <h2>
                <FiAlertTriangle /> Excesos de velocidad ({excesos.length})
              </h2>
              {excesos.length === 0 ? (
                <p className="nota">Sin excesos en este periodo.</p>
              ) : (
                <ul className="lista-excesos">
                  {excesos.map((e, i) => (
                    <li key={i}>
                      <span className="vel">{e.velocidad} km/h</span>
                      <div>
                        <strong>
                          {fechaCorta(e.fecha)} · {e.hora}
                        </strong>
                        <small className="bloque">
                          {e.via} ·{' '}
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lng}#map=17/${e.lat}/${e.lng}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {e.lat.toFixed(5)}, {e.lng.toFixed(5)}
                          </a>
                        </small>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mapa-mini">
                <Mapa
                  tramos={api.getRecorridoTramos()}
                  geocercas={api.getGeocercas()}
                  centro={[t.lat, t.lng]}
                  zoom={13}
                />
                <LeyendaDesplazamiento />
              </div>
              <small className="nota">
                Recorrido de ejemplo. Con el GPS real se verá el recorrido de la jornada elegida.
              </small>
            </section>
          </div>
        </>
      )}
      {detalle && (
        <VisitaDetalleModal
          visita={detalle}
          trabajador={t}
          tolerancia={indicadores.toleranciaSalidaMin}
          onCerrar={() => setDetalle(null)}
        />
      )}
    </div>
  );
}
