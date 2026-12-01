import { useState } from 'react';
import { FiSend } from 'react-icons/fi';
import Modal from '../Modal';

const PLANTILLAS = [
  'Comunícate con la oficina, por favor.',
  'Pasa por la oficina antes de terminar tu jornada.',
  'Revisa la app: tienes una visita nueva.',
  'Tu celular no está enviando datos: revisa la señal y los datos móviles.',
];
const MAX = 300;

// Mensaje rápido a uno o varios trabajadores: les llega a la campana de la app como notificación y queda
// constancia de si lo leyeron (Novedades → Notificaciones).
export default function MensajeRapidoModal({ destinatarios, onCerrar, onEnviar }) {
  const [texto, setTexto] = useState('');
  const limpio = texto.trim();
  return (
    <Modal
      titulo="Mensaje rápido"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn primario" disabled={limpio.length < 3} onClick={() => onEnviar(limpio)}>
            <FiSend /> Enviar a {destinatarios.length} {destinatarios.length === 1 ? 'trabajador' : 'trabajadores'}
          </button>
        </>
      }
    >
      <div className="destinatarios">
        <span>Para:</span>
        {destinatarios.map((t) => (
          <span key={t.id} className="chip muted">
            {t.nombres} {t.apellidos}
          </span>
        ))}
      </div>
      <label className="campo-bloque">
        Mensaje
        <textarea
          rows={4}
          value={texto}
          maxLength={MAX}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Escribe el mensaje…"
        />
        <small className="nota">
          {texto.length} / {MAX}
        </small>
      </label>
      <div className="plantillas">
        <small>Mensajes frecuentes:</small>
        {PLANTILLAS.map((p) => (
          <button key={p} className="chip muted chip-filtro" onClick={() => setTexto(p)}>
            {p}
          </button>
        ))}
      </div>
      <small className="nota">
        Les llega a la app como notificación. En Novedades → Notificaciones queda si lo leyeron y a qué hora. El envío
        queda en la bitácora.
      </small>
    </Modal>
  );
}
