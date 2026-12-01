import { FiBell, FiCheck } from 'react-icons/fi';
import { avisosEmpresa, diasEntre, fechaLarga, usePlataforma } from '../../context/PlataformaContext';
import { aTextoFecha } from '../../utils/fechas';

const fechaHora = (iso) =>
  new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Avisos del administrador de la aplicación: prueba y días adicionales por terminar, pagos por vencer,
// suspensiones, documentos por vencer, solicitudes pendientes y lo que subieron los administradores de empresa.
export function contarAvisos({ empresas, documentos, solicitudes, notificaciones }, hoy = aTextoFecha(new Date())) {
  return (
    empresas.reduce((t, e) => t + avisosEmpresa(e, hoy).length, 0) +
    documentos.filter((d) => d.vence && diasEntre(hoy, d.vence) <= 30).length +
    solicitudes.filter((s) => s.estado === 'pendiente').length +
    notificaciones.filter((n) => !n.leida).length
  );
}

export default function AvisosPanel({ onAbrir }) {
  const { empresas, documentos, solicitudes, notificaciones, marcarLeidas } = usePlataforma();
  const hoy = aTextoFecha(new Date());
  const nombre = (id) => {
    const e = empresas.find((x) => x.id === id);
    return e?.acronimo || e?.nombre || '—';
  };
  const deEmpresas = empresas.flatMap((e) => avisosEmpresa(e, hoy).map((a) => ({ ...a, empresa: e })));
  const docs = documentos.filter((d) => d.vence && diasEntre(hoy, d.vence) <= 30);
  const pendientes = solicitudes.filter((s) => s.estado === 'pendiente');

  return (
    <div className="avisos-plataforma">
      <section className="panel">
        <h2>Prueba, días adicionales y pagos</h2>
        {deEmpresas.length ? (
          <ul className="lista-avisos">
            {deEmpresas.map((a, i) => (
              <li key={i} className={`aviso ${a.nivel}`}>
                <button className="enlace" onClick={() => onAbrir(a.empresa.id, 'plan')}>
                  {a.empresa.acronimo || a.empresa.nombre}
                </button>
                : {a.texto}
              </li>
            ))}
          </ul>
        ) : (
          <p className="nota">Sin avisos de prueba, días adicionales o pagos.</p>
        )}
        <small className="nota">
          El cliente ve el mismo aviso arriba en su web. Con Supabase también llega por correo: 3 días antes, el último
          día y al suspender.
        </small>
      </section>

      <section className="panel">
        <h2>Documentos por vencer ({docs.length})</h2>
        {docs.length ? (
          <ul className="lista-avisos">
            {docs.map((d) => (
              <li key={d.id} className={`aviso ${diasEntre(hoy, d.vence) < 0 ? 'error' : 'advertencia'}`}>
                <button className="enlace" onClick={() => onAbrir(d.empresaId, 'documentos')}>
                  {nombre(d.empresaId)}
                </button>
                : {d.nombre} vence el {fechaLarga(d.vence)}.
              </li>
            ))}
          </ul>
        ) : (
          <p className="nota">Ningún documento vence en los próximos 30 días.</p>
        )}
      </section>

      <section className="panel">
        <h2>Solicitudes de cambio de administrador pendientes ({pendientes.length})</h2>
        {pendientes.length ? (
          <ul className="lista-avisos">
            {pendientes.map((s) => (
              <li key={s.id} className="aviso advertencia">
                <button className="enlace" onClick={() => onAbrir(s.empresaId, 'administrador')}>
                  {nombre(s.empresaId)}
                </button>
                : {s.solicitadaPor} pidió el cambio de {s.anterior?.nombre} a {s.nuevo.nombre}.
              </li>
            ))}
          </ul>
        ) : (
          <p className="nota">No hay solicitudes pendientes.</p>
        )}
      </section>

      <section className="panel">
        <div className="panel-cab">
          <h2>
            <FiBell /> Notificaciones
          </h2>
          <button className="btn peq" onClick={marcarLeidas} disabled={!notificaciones.some((n) => !n.leida)}>
            <FiCheck /> Marcar todas como leídas
          </button>
        </div>
        <ul className="lista-notif">
          {notificaciones.map((n) => (
            <li key={n.id} className={n.leida ? '' : 'nueva'}>
              <small>{fechaHora(n.fecha)}</small> <strong>{nombre(n.empresaId)}</strong>: {n.texto}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
