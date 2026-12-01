import { useState } from 'react';
import { FiPause, FiPlay, FiX } from 'react-icons/fi';
import Modal from '../Modal';
import { usePlataforma } from '../../context/PlataformaContext';
import { useSesion } from '../../context/SesionContext';
import { useBitacora } from '../../context/BitacoraContext';

const MOTIVOS = [
  'Incumplimiento del contrato',
  'El cliente pidió pausar el servicio',
  'Terminación del contrato',
  'Pago reversado o sin fondos',
  'Seguridad: posible acceso no autorizado',
];

// Suspender o reactivar una empresa a mano. Pide confirmación y motivo (obligatorio).
// El motivo queda en la bitácora, en la ficha de la empresa y en el aviso que ve el cliente en su web.
export default function SuspenderModal({ empresa: e, onCerrar }) {
  const { suspenderEmpresa } = usePlataforma();
  const { usuario } = useSesion();
  const { registrar } = useBitacora();
  const suspender = !e.suspendidaManual;
  const [motivo, setMotivo] = useState('');
  const valido = motivo.trim().length >= 10;

  const confirmar = () => {
    suspenderEmpresa(e.id, suspender, motivo.trim(), usuario.nombre);
    registrar({
      accion: suspender ? 'Suspendió la empresa' : 'Reactivó la empresa',
      detalle: `${e.nombre} · ${motivo.trim()}`,
      antes: suspender ? 'Activa' : `Suspendida: ${e.suspension?.motivo ?? ''}`,
      despues: suspender ? `Suspendida: ${motivo.trim()}` : 'Activa',
      empresa: e.id,
    });
    onCerrar();
  };

  return (
    <Modal
      titulo={`${suspender ? 'Suspender' : 'Reactivar'} · ${e.acronimo || e.nombre}`}
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            <FiX /> Cancelar
          </button>
          <button className={`btn ${suspender ? 'peligro' : 'primario'}`} disabled={!valido} onClick={confirmar}>
            {suspender ? <FiPause /> : <FiPlay />} {suspender ? 'Sí, suspender' : 'Sí, reactivar'}
          </button>
        </>
      }
    >
      <div className="form-actividad">
        {suspender ? (
          <div className="aviso advertencia">
            Al suspender, la web de {e.acronimo || e.nombre} queda <strong>solo para consultar</strong> y la app de sus
            trabajadores <strong>deja de registrar</strong>. Los datos no se borran. El cliente verá el motivo arriba en
            su web.
          </div>
        ) : (
          <div className="aviso info">
            Está suspendida desde el{' '}
            {e.suspension?.fecha ? new Date(e.suspension.fecha).toLocaleDateString('es-CO') : '—'} por:{' '}
            <strong>{e.suspension?.motivo ?? 'sin motivo registrado'}</strong>. Al reactivarla, todo vuelve a funcionar.
          </div>
        )}
        {suspender && (
          <div className="sugerencias">
            <small className="nota">Motivos frecuentes:</small>
            {MOTIVOS.map((m) => (
              <button key={m} className="btn peq" onClick={() => setMotivo(m)}>
                {m}
              </button>
            ))}
          </div>
        )}
        <label>
          <span>{suspender ? 'Motivo de la suspensión' : 'Nota de la reactivación'} (obligatorio)</span>
          <textarea
            rows={3}
            value={motivo}
            onChange={(x) => setMotivo(x.target.value)}
            placeholder={suspender ? 'Ej.: incumplimiento del contrato, cláusula 5' : 'Ej.: el cliente se puso al día'}
          />
        </label>
        {!valido && <small className="nota">Escribe al menos 10 letras.</small>}
      </div>
    </Modal>
  );
}
