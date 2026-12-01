import { useEffect, useRef, useState } from 'react';
import {
  FiAlertTriangle,
  FiBattery,
  FiClock,
  FiMaximize,
  FiMinimize,
  FiNavigation,
  FiPhone,
  FiPower,
  FiRefreshCw,
  FiSettings,
  FiUsers,
  FiWifiOff,
  FiX,
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import Mapa from '../components/Mapa';
import LeyendaDesplazamiento from '../components/LeyendaDesplazamiento';
import { infoModo } from '../utils/desplazamiento';
import Avatar from '../components/Avatar';
import { estadoInfo } from '../constants/estados';
import { useSesion } from '../context/SesionContext';
import { useEmpresa } from '../hooks/useEmpresa';
import { api } from '../services/api';
import { useConfig } from '../context/ConfigContext';
import ChipEficiencia from '../components/ChipEficiencia';
import ApagarGpsModal from '../components/ApagarGpsModal';
import { useNovedades } from '../context/NovedadesContext';
import { usePermisos } from '../context/PermisosContext';

const SEGUNDOS_ACTUALIZAR = 30; // cada cuánto se actualiza solo (con Supabase: en tiempo real)
const CLAVE_CUADRO = 'miruta.mapa.cuadroPersonal';

// Fuera de su horario no se muestra dónde está la persona (Habeas Data). Dentro del horario sí, aunque esté
// sin reporte o con el teléfono apagado (se ve su última ubicación).
const enJornada = (t) => t.estado !== 'fuera_horario';
// "hace 18 min" → "18 min sin datos"
const sinDatos = (t) => `${t.ultimoReporte.replace(/^hace /, '')} sin datos`;

// Avisos de un trabajador para la lista (nivel: 3 grave · 2 medio · 1 leve). Fuera de horario no hay avisos.
function avisosDe(t, ind) {
  if (!enJornada(t)) return [];
  const a = [];
  if (t.estado === 'apagado')
    a.push({
      k: 'apagado',
      nivel: 3,
      Icono: FiPower,
      corto: sinDatos(t),
      texto: `Teléfono apagado · último envío ${t.ultimoReporte}`,
    });
  if (t.estado === 'sin_reporte')
    a.push({
      k: 'sinReporte',
      nivel: 2,
      Icono: FiWifiOff,
      corto: sinDatos(t),
      texto: `Sin reporte · último envío ${t.ultimoReporte}`,
    });
  if (t.velocidad > ind.limiteVelocidad)
    a.push({
      k: 'velocidad',
      nivel: 3,
      Icono: FiNavigation,
      corto: `${t.velocidad} km/h`,
      texto: `Exceso de velocidad: ${t.velocidad} km/h (límite ${ind.limiteVelocidad} km/h)`,
    });
  if (t.bateria < ind.bateriaBajaPct)
    a.push({
      k: 'bateria',
      nivel: 1,
      Icono: FiBattery,
      corto: `${t.bateria} %`,
      texto: `Batería baja: ${t.bateria} %`,
    });
  return a;
}
const gravedad = (t, ind) => (enJornada(t) ? Math.max(0, ...avisosDe(t, ind).map((a) => a.nivel)) : -1);

// Opciones del cuadro personalizable (cada persona elige cuál ver; se recuerda en este navegador)
const OPCIONES_CUADRO = {
  geocercas: { texto: 'Dentro de geocercas', cumple: (t) => enJornada(t) && !!t.geocercaActual },
  fueraGeocercas: { texto: 'Fuera de geocercas', cumple: (t) => enJornada(t) && !t.geocercaActual },
  conAvisos: { texto: 'Con avisos', cumple: (t, ind) => avisosDe(t, ind).length > 0 },
  sinReporte: {
    texto: 'Sin reporte o apagados',
    cumple: (t) => t.estado === 'sin_reporte' || t.estado === 'apagado',
  },
  bateriaBaja: { texto: 'Batería baja', cumple: (t, ind) => enJornada(t) && t.bateria < ind.bateriaBajaPct },
  velocidad: { texto: 'Exceso de velocidad', cumple: (t, ind) => enJornada(t) && t.velocidad > ind.limiteVelocidad },
  vehiculo: { texto: 'En vehículo', cumple: (t) => enJornada(t) && t.modo === 'vehiculo' },
  aPie: { texto: 'A pie', cumple: (t) => enJornada(t) && t.modo === 'a_pie' },
  pendientes: { texto: 'Con puntos sin enviar', cumple: (t) => enJornada(t) && t.puntosPendientes > 0 },
};

// Filtro con un clic: 'activos', 'estado:en_ruta' o 'cuadro:geocercas'
function cumpleFiltro(t, filtro, ind) {
  if (!filtro) return true;
  if (filtro === 'activos') return t.estado === 'en_ruta' || t.estado === 'detenido';
  const [tipo, valor] = filtro.split(':');
  if (tipo === 'estado') return t.estado === valor;
  if (tipo === 'cuadro') return OPCIONES_CUADRO[valor]?.cumple(t, ind) ?? true;
  return true;
}
const textoFiltro = (filtro) =>
  filtro === 'activos'
    ? 'Trabajadores activos'
    : filtro?.startsWith('estado:')
      ? estadoInfo[filtro.slice(7)]?.texto
      : OPCIONES_CUADRO[filtro?.slice(7)]?.texto;

const textoHace = (seg) =>
  seg < 5 ? 'hace un momento' : seg < 60 ? `hace ${seg} s` : `hace ${Math.floor(seg / 60)} min`;
// Celular colombiano para llamar o escribir por WhatsApp: 300 512 8890 → 573005128890
const celular = (tel) => {
  const d = (tel ?? '').replace(/\D/g, '');
  return d.length === 10 ? `57${d}` : d;
};

export default function MapaVivoScreen() {
  const { apagados, apagarGps } = useNovedades();
  const [apagando, setApagando] = useState(null);
  const apagadoHoy = (id) =>
    apagados.find((a) => a.trabajadorId === id && new Date(a.hora).toDateString() === new Date().toDateString());
  const { irA, usuario } = useSesion();
  const { puede, misGrupos, personas, gruposDe } = usePermisos();
  const { trabajadores: lista } = useEmpresa();
  const geocercas = api.getGeocercas();
  const { indicadores } = useConfig();
  const [sel, setSel] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [filtro, setFiltro] = useState(null);
  const [grupo, setGrupo] = useState(''); // '' todos · 'g:Zona Norte' · 's:u2' (supervisor)
  const [verTodos, setVerTodos] = useState(0);
  const [cuadro, setCuadro] = useState(() => {
    try {
      const v = localStorage.getItem(CLAVE_CUADRO);
      return OPCIONES_CUADRO[v] ? v : 'geocercas';
    } catch {
      return 'geocercas';
    }
  });
  const [eligiendoCuadro, setEligiendoCuadro] = useState(false);

  // Hora de actualización: se actualiza sola cada 30 s o con el botón
  const [actualizado, setActualizado] = useState(() => Date.now());
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);
  const segundos = Math.max(0, Math.round((ahora - actualizado) / 1000));
  // Demo: los datos son de ejemplo; con Supabase aquí se vuelven a leer las posiciones
  const actualizar = () => {
    setActualizado(Date.now());
    setAhora(Date.now());
  };
  useEffect(() => {
    if (segundos >= SEGUNDOS_ACTUALIZAR) actualizar();
  }, [segundos]);

  // Pantalla completa (para tenerlo en un televisor en la oficina)
  const panelMapa = useRef(null);
  const [completa, setCompleta] = useState(false);
  useEffect(() => {
    const cambio = () => setCompleta(document.fullscreenElement === panelMapa.current);
    document.addEventListener('fullscreenchange', cambio);
    return () => document.removeEventListener('fullscreenchange', cambio);
  }, []);
  const pantallaCompleta = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else panelMapa.current?.requestFullscreen?.();
  };

  // Supervisores (personas de la web con grupos a cargo), para que el administrador filtre por ellos
  const supervisores = misGrupos ? [] : personas.filter((p) => p.usaWeb && gruposDe(p.id).length);
  const grupos = [...new Set(lista.map((t) => t.grupo).filter(Boolean))].sort();
  const base = lista.filter((t) =>
    !grupo ? true : grupo.startsWith('g:') ? t.grupo === grupo.slice(2) : gruposDe(grupo.slice(2)).includes(t.grupo),
  );

  const activos = base.filter((t) => t.estado === 'en_ruta' || t.estado === 'detenido').length;
  const kmHoy = base.reduce((s, t) => s + t.kmHoy, 0);
  const nombres = new Set(base.map((t) => `${t.nombres} ${t.apellidos}`));
  const abiertas = api
    .getAlertas(indicadores.limiteVelocidad)
    .filter((a) => a.estado === 'abierta' && (!a.trabajador || nombres.has(a.trabajador))).length;
  const nCuadro = base.filter((t) => OPCIONES_CUADRO[cuadro].cumple(t, indicadores)).length;
  const elegirCuadro = (v) => {
    if (filtro === `cuadro:${cuadro}`) setFiltro(`cuadro:${v}`);
    setCuadro(v);
    setEligiendoCuadro(false);
    try {
      localStorage.setItem(CLAVE_CUADRO, v);
    } catch {
      // queda en memoria
    }
  };
  const alternar = (f) => setFiltro((actual) => (actual === f ? null : f));

  // Lista: primero los que tienen problemas (lo más grave arriba); fuera de horario al final
  const visibles = base
    .filter((t) => cumpleFiltro(t, filtro, indicadores))
    .filter((t) => `${t.nombres} ${t.apellidos} ${t.vehiculoPlaca ?? ''}`.toLowerCase().includes(buscar.toLowerCase()))
    .sort(
      (a, b) =>
        gravedad(b, indicadores) - gravedad(a, indicadores) ||
        `${a.nombres} ${a.apellidos}`.localeCompare(`${b.nombres} ${b.apellidos}`),
    );
  // En el mapa solo los que están en su jornada
  const enMapa = visibles.filter(enJornada);

  const actual = lista.find((t) => t.id === sel);
  const ocultoActual = actual && !enJornada(actual);
  // Eficiencia de reportes de hoy del trabajador seleccionado
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const efHoy = actual
    ? api.getIndicadoresDiarios({
        empresaId: actual.empresaId,
        trabajadorId: actual.id,
        desde: hoy,
        hasta: hoy,
        limiteVelocidad: indicadores.limiteVelocidad,
      })[0]
    : null;
  const modo = actual?.modo ? infoModo(actual.modo, actual.vehiculoTipo) : null;

  return (
    <div className="pagina">
      {misGrupos && (
        <div className="aviso info">
          <FiUsers /> Ves solo a los trabajadores de tus grupos a cargo: <strong>{misGrupos.join(', ')}</strong>.
        </div>
      )}
      <div className="kpis">
        <button className={`kpi kpi-filtro ${filtro === 'activos' ? 'sel' : ''}`} onClick={() => alternar('activos')}>
          <span>Trabajadores activos</span>
          <strong>
            {activos} / {base.length}
          </strong>
        </button>
        <div className="kpi">
          <span>Kilómetros hoy</span>
          <strong>{kmHoy.toFixed(1)} km</strong>
        </div>
        {/* Cuadro personalizable: cada persona elige qué contar */}
        <div className={`kpi kpi-filtro kpi-personal ${filtro === `cuadro:${cuadro}` ? 'sel' : ''}`}>
          <button className="kpi-area" onClick={() => alternar(`cuadro:${cuadro}`)}>
            <span>{OPCIONES_CUADRO[cuadro].texto}</span>
            <strong>{nCuadro}</strong>
          </button>
          <button
            className="icono kpi-config"
            title="Elegir qué muestra este cuadro"
            onClick={() => setEligiendoCuadro((v) => !v)}
          >
            <FiSettings />
          </button>
          {eligiendoCuadro && (
            <div className="menu-cuadro">
              <small>¿Qué quieres ver en este cuadro?</small>
              {Object.entries(OPCIONES_CUADRO).map(([k, o]) => (
                <button key={k} className={k === cuadro ? 'sel' : ''} onClick={() => elegirCuadro(k)}>
                  {o.texto}
                  <em>{base.filter((t) => o.cumple(t, indicadores)).length}</em>
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="kpi kpi-alerta" onClick={() => irA('alertas')}>
          <span>Alertas abiertas</span>
          <strong>
            <FiAlertTriangle /> {abiertas}
          </strong>
        </button>
      </div>

      <div className="barra-mapa">
        {(grupos.length > 1 || supervisores.length > 0) && (
          <select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
            <option value="">{misGrupos ? 'Todos mis grupos' : 'Todos los trabajadores'}</option>
            <optgroup label="Por grupo">
              {grupos.map((g) => (
                <option key={g} value={`g:${g}`}>
                  {g}
                </option>
              ))}
            </optgroup>
            {supervisores.length > 0 && (
              <optgroup label="Por supervisor">
                {supervisores.map((p) => (
                  <option key={p.id} value={`s:${p.id}`}>
                    {p.nombres} {p.apellidos} ({gruposDe(p.id).join(', ')})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}
        {filtro && (
          <span className="chip info filtro-activo">
            Filtro: {textoFiltro(filtro)}
            <button className="icono" title="Quitar filtro" onClick={() => setFiltro(null)}>
              <FiX />
            </button>
          </span>
        )}
        <span className="actualizado">
          <FiClock /> Actualizado {textoHace(segundos)}
          <button className="btn peq" onClick={actualizar} title="Actualizar ahora">
            <FiRefreshCw /> Actualizar
          </button>
        </span>
      </div>

      <div className="mapa-layout">
        <section className="panel lista-trabajadores">
          <input
            className="buscar"
            placeholder="Buscar trabajador o placa…"
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
          />
          <ul>
            {visibles.map((t) => {
              const avisos = avisosDe(t, indicadores);
              return (
                <li key={t.id} className={sel === t.id ? 'sel' : ''} onClick={() => setSel(t.id)}>
                  <Avatar nombres={t.nombres} apellidos={t.apellidos} foto={t.foto} tam={38} />
                  <div className="datos">
                    <strong>
                      {t.nombres} {t.apellidos}
                    </strong>
                    <small>
                      {t.vehiculoPlaca ?? 'Sin vehículo'} · {t.ultimoReporte}
                    </small>
                    {avisos.length > 0 && (
                      <span className="avisos-trab">
                        {avisos.map(({ k, Icono, corto, texto, nivel }) => (
                          <i key={k} className={`aviso-ic n${nivel}`} title={texto}>
                            <Icono /> {corto}
                          </i>
                        ))}
                      </span>
                    )}
                  </div>
                  <span className={`chip ${estadoInfo[t.estado].clase}`}>{estadoInfo[t.estado].texto}</span>
                </li>
              );
            })}
            {visibles.length === 0 && <li className="nota">No hay trabajadores con este filtro.</li>}
          </ul>
          <div className="leyenda">
            {Object.entries(estadoInfo).map(([k, v]) => (
              <button
                key={k}
                className={`chip ${v.clase} chip-filtro ${filtro === `estado:${k}` ? 'sel' : ''}`}
                onClick={() => alternar(`estado:${k}`)}
                title={`Ver solo: ${v.texto}`}
              >
                {v.texto} · {base.filter((t) => t.estado === k).length}
              </button>
            ))}
          </div>
        </section>

        <section className="panel mapa-panel" ref={panelMapa}>
          <Mapa
            trabajadores={enMapa}
            geocercas={geocercas}
            seleccionado={sel}
            onSeleccionar={setSel}
            enfoque
            verTodos={verTodos}
          />
          <div className="mapa-botones">
            <button
              className="btn peq"
              onClick={() => {
                setSel(null);
                setVerTodos((n) => n + 1);
              }}
            >
              <FiUsers /> Ver a todos
            </button>
            <button className="btn peq" onClick={pantallaCompleta}>
              {completa ? <FiMinimize /> : <FiMaximize />} {completa ? 'Salir' : 'Pantalla completa'}
            </button>
            {completa && <span className="chip muted">Actualizado {textoHace(segundos)}</span>}
          </div>
          <LeyendaDesplazamiento flotante />
          {actual && (
            <div className="ficha-flotante">
              <div className="ficha-cab">
                <div className="ficha-persona">
                  <Avatar nombres={actual.nombres} apellidos={actual.apellidos} foto={actual.foto} tam={52} />
                  <div>
                    <strong>
                      {actual.nombres} {actual.apellidos}
                    </strong>
                    <span className={`chip ${estadoInfo[actual.estado].clase}`}>{estadoInfo[actual.estado].texto}</span>
                  </div>
                </div>
                <button className="icono" onClick={() => setSel(null)}>
                  ×
                </button>
              </div>

              {/* Contacto directo */}
              {actual.telefono && (
                <div className="ficha-contacto">
                  <a className="btn peq" href={`tel:+${celular(actual.telefono)}`}>
                    <FiPhone /> Llamar
                  </a>
                  <a
                    className="btn peq whatsapp"
                    href={`https://wa.me/${celular(actual.telefono)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <FaWhatsapp /> WhatsApp
                  </a>
                </div>
              )}

              <h4>Ahora</h4>
              {ocultoActual ? (
                <p className="nota">
                  Está fuera de su horario: su ubicación no se muestra. Último envío: {actual.ultimoReporte}.
                </p>
              ) : (
                <dl>
                  <dt>Vehículo</dt>
                  <dd>{actual.vehiculoPlaca ?? '—'}</dd>
                  <dt>Desplazamiento</dt>
                  <dd>{modo ? `${modo.emoji} ${modo.texto}` : '—'}</dd>
                  <dt>
                    <FiNavigation /> Velocidad
                  </dt>
                  <dd className={actual.velocidad > indicadores.limiteVelocidad ? 'texto-danger' : ''}>
                    {actual.velocidad} km/h
                  </dd>
                  <dt>
                    <FiBattery /> Batería
                  </dt>
                  <dd className={actual.bateria < indicadores.bateriaBajaPct ? 'texto-danger' : ''}>
                    {actual.bateria} %
                  </dd>
                  <dt>Último envío</dt>
                  <dd>{actual.ultimoReporte}</dd>
                  <dt>Puntos sin enviar</dt>
                  <dd className={actual.puntosPendientes ? 'texto-naranja' : ''}>
                    {actual.puntosPendientes ? `${actual.puntosPendientes} en cola` : 'Al día'}
                  </dd>
                  <dt>Geocerca</dt>
                  <dd>{actual.geocercaActual ?? 'Fuera de geocercas'}</dd>
                </dl>
              )}

              <h4>Hoy</h4>
              <dl>
                <dt>Km hoy</dt>
                <dd>{actual.kmHoy} km</dd>
                <dt>Eficiencia</dt>
                <dd>
                  <ChipEficiencia pct={efHoy?.eficiencia ?? null} />
                </dd>
                <dt>Vel. prom. / máx.</dt>
                <dd>
                  {efHoy ? (
                    <>
                      {efHoy.velPromedio} /{' '}
                      <span className={efHoy.velMax > indicadores.limiteVelocidad ? 'texto-danger' : ''}>
                        {efHoy.velMax}
                      </span>{' '}
                      km/h
                    </>
                  ) : (
                    '—'
                  )}
                </dd>
                {efHoy?.horasExtra && (
                  <>
                    <dt>Horas extras</dt>
                    <dd className="texto-morado">
                      {efHoy.horasExtra.fin
                        ? `${String(efHoy.horasExtra.horas).replace('.', ',')} h`
                        : `En curso desde ${efHoy.horasExtra.inicio.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}`}
                    </dd>
                  </>
                )}
                <dt>Horario</dt>
                <dd>{actual.horario}</dd>
              </dl>

              <button
                className="btn ancho"
                onClick={() => irA('historial', { trabajadorId: actual.id, periodo: 'Día' })}
              >
                Ver recorrido de hoy
              </button>
              {/* Apagar GPS: solo quien tenga el permiso web.gps.apagar (y los administradores) */}
              {apagadoHoy(actual.id) ? (
                <div className="aviso error">
                  GPS apagado por {apagadoHoy(actual.id).por} a las{' '}
                  {new Date(apagadoHoy(actual.id).hora).toLocaleTimeString('es-CO', {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                  . Motivo: {apagadoHoy(actual.id).motivo}
                </div>
              ) : (
                puede('web.gps.apagar') &&
                !ocultoActual && (
                  <button className="btn ancho peligro" onClick={() => setApagando(actual)}>
                    <FiPower /> Apagar GPS
                  </button>
                )
              )}
            </div>
          )}
        </section>
      </div>
      {apagando && (
        <ApagarGpsModal
          trabajador={apagando}
          usuario={usuario}
          onCerrar={() => setApagando(null)}
          onConfirmar={(r) => {
            apagarGps(r);
            setApagando(null);
          }}
        />
      )}
    </div>
  );
}
