import { useMemo, useState } from 'react';
import { FiCheck, FiMapPin, FiMessageSquare, FiPhone } from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { alertaInfo as info } from '../constants/alertas';
import { usePermisos } from '../context/PermisosContext';
import { useSesion } from '../context/SesionContext';
import { useNovedades } from '../context/NovedadesContext';
import { useAlertas, GRAVEDADES } from '../hooks/useAlertas';
import FiltroPeriodo, { periodoInicial } from '../components/FiltroPeriodo';
import { deTextoFecha, validarRango } from '../utils/fechas';
import Modal from '../components/Modal';
import MensajeRapidoModal from '../components/mapa/MensajeRapidoModal';

const ESTADOS = [
  ['sinAtender', 'Sin atender'],
  ['cerrada', 'Atendidas'],
  ['informativa', 'Informativas'],
  ['todas', 'Todas'],
];
const TEXTO_ESTADO = { abierta: 'Abierta', vista: 'Vista', cerrada: 'Atendida', informativa: 'Informativa' };
const CLASE_ESTADO = { abierta: 'danger', vista: 'info', cerrada: 'ok', informativa: 'muted' };
const horaDe = (iso) => {
  const d = new Date(iso);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const fechaCorta = (d) => {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  if (d >= hoy) return 'Hoy';
  if (d >= ayer) return 'Ayer';
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
};
const textoMin = (m) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`);
const celular = (tel) => {
  const d = (tel ?? '').replace(/\D/g, '');
  return d.length === 10 ? `57${d}` : d;
};

export default function AlertasScreen() {
  const { usuario, irA } = useSesion();
  const { puede } = usePermisos();
  const { marcarAlertaVista, atenderAlertas, enviarMensaje } = useNovedades();
  const [filtro, setFiltro] = useState(periodoInicial('Día'));
  const error = validarRango(filtro.desde, filtro.hasta);
  const desde = useMemo(() => deTextoFecha(filtro.desde), [filtro.desde]);
  const hasta = useMemo(() => deTextoFecha(filtro.hasta), [filtro.hasta]);
  const alertas = useAlertas({ desde, hasta });

  const [estado, setEstado] = useState('sinAtender');
  const [tipo, setTipo] = useState('');
  const [trab, setTrab] = useState('');
  const [gravedad, setGravedad] = useState('');
  const [porTrabajador, setPorTrabajador] = useState(false);
  const [marcadas, setMarcadas] = useState([]);
  const [atendiendo, setAtendiendo] = useState(null); // alertas a atender
  const [mensajeA, setMensajeA] = useState(null);
  const [abierta, setAbierta] = useState(null);
  const yo = usuario?.nombre ?? 'Administrador';

  const lista = alertas
    .filter((a) =>
      estado === 'todas'
        ? true
        : estado === 'sinAtender'
          ? a.estado === 'abierta' || a.estado === 'vista'
          : a.estado === estado,
    )
    .filter((a) => !tipo || a.tipo === tipo)
    .filter((a) => !trab || a.trabajadorId === trab)
    .filter((a) => !gravedad || a.gravedad === gravedad);

  // Resumen del periodo
  const sinAtender = alertas.filter((a) => a.estado === 'abierta' || a.estado === 'vista');
  const criticas = sinAtender.filter((a) => a.gravedad === 'critica').length;
  const cerradas = alertas.filter((a) => a.estado === 'cerrada');
  const conHora = cerradas.filter((a) => a.cerradaEn);
  const promedio = conHora.length
    ? conHora.reduce((s, a) => s + Math.max(0, (new Date(a.cerradaEn) - a.momento) / 60000), 0) / conHora.length
    : null;

  // Grupos: por gravedad (por defecto) o por trabajador
  const grupos = porTrabajador
    ? [...new Set(lista.map((a) => a.trabajador ?? 'Sin trabajador'))].map((n) => ({
        clave: n,
        titulo: n,
        clase: 'muted',
        items: lista.filter((a) => (a.trabajador ?? 'Sin trabajador') === n),
      }))
    : Object.entries(GRAVEDADES)
        .map(([k, g]) => ({ clave: k, titulo: g.texto, clase: g.clase, items: lista.filter((a) => a.gravedad === k) }))
        .filter((g) => g.items.length);
  if (porTrabajador) grupos.sort((a, b) => b.items.length - a.items.length);

  const trabajadoresConAlertas = [...new Map(alertas.filter((a) => a.t).map((a) => [a.t.id, a.t])).values()];
  const tiposConAlertas = [...new Set(alertas.map((a) => a.tipo))];
  const puedeAtender = puede('web.alertas.atender');
  const marcar = (id) => setMarcadas((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const abrir = (a) => {
    setAbierta(abierta === a.id ? null : a.id);
    marcarAlertaVista(a, yo);
  };

  return (
    <div className="pagina">
      <div className="kpis">
        <div className="kpi">
          <span>Sin atender</span>
          <strong>{sinAtender.length}</strong>
        </div>
        <div className={`kpi ${criticas ? 'kpi-alerta' : ''}`}>
          <span>Críticas sin atender</span>
          <strong>{criticas}</strong>
        </div>
        <div className="kpi">
          <span>Atendidas</span>
          <strong>{cerradas.length}</strong>
        </div>
        <div className="kpi">
          <span>Tiempo promedio de atención</span>
          <strong>{promedio == null ? '—' : textoMin(promedio)}</strong>
        </div>
      </div>

      <div className="barra">
        <FiltroPeriodo valor={filtro} onCambiar={setFiltro} error={error} />
      </div>
      <div className="barra">
        <div className="segmentos">
          {ESTADOS.map(([k, t]) => (
            <button key={k} className={k === estado ? 'activo' : ''} onClick={() => setEstado(k)}>
              {t}
            </button>
          ))}
        </div>
        <select value={gravedad} onChange={(e) => setGravedad(e.target.value)}>
          <option value="">Toda gravedad</option>
          {Object.entries(GRAVEDADES).map(([k, g]) => (
            <option key={k} value={k}>
              {g.texto}
            </option>
          ))}
        </select>
        <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          {tiposConAlertas.map((k) => (
            <option key={k} value={k}>
              {info[k]?.texto ?? k}
            </option>
          ))}
        </select>
        <select value={trab} onChange={(e) => setTrab(e.target.value)}>
          <option value="">Todos los trabajadores</option>
          {trabajadoresConAlertas.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombres} {t.apellidos}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={porTrabajador} onChange={(e) => setPorTrabajador(e.target.checked)} /> Agrupar
          por trabajador
        </label>
      </div>

      {marcadas.length > 0 && (
        <div className="barra-marcadas">
          <span>
            {marcadas.length} {marcadas.length === 1 ? 'alerta seleccionada' : 'alertas seleccionadas'}
          </span>
          <button
            className="btn peq primario"
            onClick={() => setAtendiendo(alertas.filter((a) => marcadas.includes(a.id)))}
          >
            <FiCheck /> Atender las {marcadas.length}
          </button>
          <button className="enlace" onClick={() => setMarcadas([])}>
            Quitar selección
          </button>
        </div>
      )}

      {grupos.map((g) => (
        <section key={g.clave} className="panel">
          <h2 className="titulo-grupo-alertas">
            <span className={`chip ${g.clase}`}>{g.items.length}</span> {g.titulo}
            {puedeAtender && g.items.some((a) => a.estado === 'abierta' || a.estado === 'vista') && (
              <button
                className="enlace"
                onClick={() =>
                  setMarcadas(g.items.filter((a) => a.estado === 'abierta' || a.estado === 'vista').map((a) => a.id))
                }
              >
                Seleccionar las sin atender
              </button>
            )}
          </h2>
          <ul className="lista-alertas">
            {g.items.map((a) => {
              const atendible = puedeAtender && (a.estado === 'abierta' || a.estado === 'vista');
              return (
                <li
                  key={a.id}
                  className={`${a.estado === 'abierta' ? 'nueva' : ''} ${abierta === a.id ? 'abierta' : ''}`}
                >
                  <div className="alerta-fila" onClick={() => abrir(a)}>
                    {atendible ? (
                      <input
                        type="checkbox"
                        checked={marcadas.includes(a.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => marcar(a.id)}
                        title="Seleccionar"
                      />
                    ) : (
                      <span />
                    )}
                    <span className={`alerta-icono ${info[a.tipo]?.clase}`}>{info[a.tipo]?.icono}</span>
                    <div className="datos">
                      <strong>
                        {info[a.tipo]?.texto ?? a.tipo}
                        {a.trabajador ? ` · ${a.trabajador}` : ''}
                      </strong>
                      <small>{a.mensaje}</small>
                    </div>
                    <span className="hora">
                      {fechaCorta(a.momento)} {a.hora}
                    </span>
                    <span className={`chip ${CLASE_ESTADO[a.estado]}`}>{TEXTO_ESTADO[a.estado]}</span>
                    {atendible ? (
                      <button
                        className="btn peq primario"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAtendiendo([a]);
                        }}
                      >
                        Atender
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                  {abierta === a.id && (
                    <div className="alerta-detalle">
                      {a.t && (
                        <div className="acciones-alerta">
                          <button className="btn peq" onClick={() => irA('mapa', { trabajadorId: a.t.id })}>
                            <FiMapPin /> Ver en el mapa
                          </button>
                          {a.t.telefono && (
                            <>
                              <a className="btn peq" href={`tel:+${celular(a.t.telefono)}`}>
                                <FiPhone /> Llamar
                              </a>
                              <a
                                className="btn peq whatsapp"
                                href={`https://wa.me/${celular(a.t.telefono)}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <FaWhatsapp /> WhatsApp
                              </a>
                            </>
                          )}
                          {puede('web.mensajes.enviar') && (
                            <button className="btn peq" onClick={() => setMensajeA([a.t])}>
                              <FiMessageSquare /> Mensaje a la app
                            </button>
                          )}
                        </div>
                      )}
                      {a.vistaPor && (
                        <small className="nota">
                          Vista por {a.vistaPor} a las {horaDe(a.vistaEn)}.
                        </small>
                      )}
                      {a.estado === 'cerrada' && (
                        <div className="aviso ok">
                          <strong>
                            Atendida por {a.cerradaPor} · {fechaCorta(new Date(a.cerradaEn))} {horaDe(a.cerradaEn)}
                          </strong>
                          <br />
                          {a.comentario}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {grupos.length === 0 && (
        <section className="panel">
          <p className="vacio">No hay alertas con estos filtros.</p>
        </section>
      )}
      <small className="nota">
        "Apagado por la persona" es una inferencia: se basa en el aviso de apagado de Android y el nivel de batería. Las
        informativas no hay que atenderlas.
      </small>

      {atendiendo && (
        <AtenderModal
          alertas={atendiendo}
          onCerrar={() => setAtendiendo(null)}
          onGuardar={(comentario) => {
            atenderAlertas(atendiendo, comentario, yo);
            setMarcadas((l) => l.filter((id) => !atendiendo.some((a) => a.id === id)));
            setAtendiendo(null);
          }}
        />
      )}
      {mensajeA && (
        <MensajeRapidoModal
          destinatarios={mensajeA}
          onCerrar={() => setMensajeA(null)}
          onEnviar={(texto) => {
            enviarMensaje({ trabajadorIds: mensajeA.map((t) => t.id), texto, por: yo });
            setMensajeA(null);
          }}
        />
      )}
    </div>
  );
}

const RESPUESTAS = [
  'Se llamó al trabajador y se resolvió.',
  'Se habló con el trabajador; queda en seguimiento.',
  'Falsa alarma.',
  'Se informó al jefe inmediato.',
];

// Atender una o varias alertas: comentario obligatorio de lo que se hizo
function AtenderModal({ alertas, onCerrar, onGuardar }) {
  const [comentario, setComentario] = useState('');
  const ok = comentario.trim().length >= 5;
  return (
    <Modal
      titulo={alertas.length === 1 ? 'Atender alerta' : `Atender ${alertas.length} alertas`}
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn primario" disabled={!ok} onClick={() => onGuardar(comentario.trim())}>
            <FiCheck /> Marcar como atendida{alertas.length === 1 ? '' : 's'}
          </button>
        </>
      }
    >
      <ul className="atender-lista">
        {alertas.slice(0, 6).map((a) => (
          <li key={a.id}>
            <strong>{info[a.tipo]?.texto}</strong> · {a.trabajador} · {a.hora}
          </li>
        ))}
        {alertas.length > 6 && <li className="nota">y {alertas.length - 6} más</li>}
      </ul>
      <label className="campo-bloque">
        ¿Qué se hizo? (obligatorio)
        <textarea
          rows={3}
          value={comentario}
          maxLength={500}
          onChange={(e) => setComentario(e.target.value)}
          placeholder="Ej.: Se llamó, dice que se quedó sin datos y ya los activó."
        />
      </label>
      <div className="plantillas">
        {RESPUESTAS.map((r) => (
          <button key={r} className="chip muted chip-filtro" onClick={() => setComentario(r)}>
            {r}
          </button>
        ))}
      </div>
      <small className="nota">Queda quién la atendió, a qué hora y el comentario (también en la bitácora).</small>
    </Modal>
  );
}
