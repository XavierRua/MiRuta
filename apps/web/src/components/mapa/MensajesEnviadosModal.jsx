import { useState } from 'react';
import { FiCheckCircle, FiClock, FiSend } from 'react-icons/fi';
import Modal from '../Modal';

const hora = (iso) => {
  const d = new Date(iso);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const fecha = (iso) => {
  const d = new Date(iso);
  const hoy = new Date();
  const ayer = new Date();
  ayer.setDate(hoy.getDate() - 1);
  if (d.toDateString() === hoy.toDateString()) return 'hoy';
  if (d.toDateString() === ayer.toDateString()) return 'ayer';
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
};

// Cada mensaje enviado con cuántos lo leyeron, quiénes no y la opción de reenviarles.
// Solo cuenta a los trabajadores que la persona puede ver (sus zonas a cargo).
export default function MensajesEnviadosModal({ mensajes, trabajadores, onReenviar, onSimular, onCerrar }) {
  const [abierto, setAbierto] = useState(null);
  const nombre = (id) => {
    const t = trabajadores.find((x) => x.id === id);
    return t ? `${t.nombres} ${t.apellidos}` : null;
  };
  // Agrupar por envío (los mensajes antiguos sin "envio" se agrupan por la hora)
  const envios = [];
  for (const m of mensajes) {
    if (!nombre(m.trabajadorId)) continue;
    const clave = m.envio ?? m.hora;
    let e = envios.find((x) => x.clave === clave);
    if (!e) {
      e = { clave, texto: m.texto, por: m.por, hora: m.hora, reenvio: !!m.reenvioDe, lista: [] };
      envios.push(e);
    }
    e.lista.push(m);
  }
  envios.sort((a, b) => new Date(b.hora) - new Date(a.hora));

  return (
    <Modal
      titulo="Mensajes enviados"
      onCerrar={onCerrar}
      pie={
        <button className="btn primario" onClick={onCerrar}>
          Cerrar
        </button>
      }
    >
      {envios.length === 0 && <p className="nota">Todavía no se ha enviado ningún mensaje.</p>}
      <ul className="envios">
        {envios.map((e, i) => {
          const leidos = e.lista.filter((m) => m.leidaEn).sort((a, b) => new Date(a.leidaEn) - new Date(b.leidaEn));
          const sinLeer = e.lista.filter((m) => !m.leidaEn);
          const pct = Math.round((leidos.length / e.lista.length) * 100);
          const verDetalle = abierto === e.clave || (abierto === null && i === 0);
          return (
            <li key={e.clave} className="envio">
              <button className="envio-cab" onClick={() => setAbierto(verDetalle ? '' : e.clave)}>
                <strong>“{e.texto}”</strong>
                <small>
                  {e.reenvio ? 'Reenviado' : 'Enviado'} {fecha(e.hora)} {hora(e.hora)} por {e.por}
                </small>
                <span className={`chip ${sinLeer.length ? 'warn' : 'ok'}`}>
                  {leidos.length} de {e.lista.length} lo leyeron
                </span>
                <span className="barra-lectura">
                  <i style={{ width: `${pct}%` }} />
                </span>
              </button>
              {verDetalle && (
                <div className="envio-detalle">
                  {leidos.length > 0 && (
                    <p>
                      <FiCheckCircle className="texto-verde" /> <strong>Leído:</strong>{' '}
                      {leidos.map((m) => `${nombre(m.trabajadorId)} (${hora(m.leidaEn)})`).join(', ')}
                    </p>
                  )}
                  {sinLeer.length > 0 && (
                    <>
                      <p>
                        <FiClock className="texto-naranja" /> <strong>Sin leer:</strong>{' '}
                        {sinLeer.map((m) => nombre(m.trabajadorId)).join(', ')}
                      </p>
                      <div className="envio-acciones">
                        <button
                          className="btn peq primario"
                          onClick={() => onReenviar({ ...e, trabajadorIds: sinLeer.map((m) => m.trabajadorId) })}
                        >
                          <FiSend /> Reenviar a {sinLeer.length === 1 ? 'quien' : `los ${sinLeer.length} que`} no lo ha
                          {sinLeer.length === 1 ? '' : 'n'} leído
                        </button>
                        <button className="enlace" onClick={() => onSimular(e.clave)} title="Solo en la demo">
                          Simular lectura (demo)
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <small className="nota">El detalle por trabajador también está en Novedades → Notificaciones.</small>
    </Modal>
  );
}
