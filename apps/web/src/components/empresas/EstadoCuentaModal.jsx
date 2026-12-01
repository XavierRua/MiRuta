import { useState } from 'react';
import { FiArchive, FiCheck, FiPause, FiPlay, FiRotateCcw, FiSearch, FiX } from 'react-icons/fi';
import Modal from '../Modal';
import { documentosFaltantes, usePlataforma } from '../../context/PlataformaContext';
import { useSesion } from '../../context/SesionContext';
import { useBitacora } from '../../context/BitacoraContext';

// Textos de cada cambio de estado de la cuenta (todos piden confirmación y motivo)
export const ACCIONES_CUENTA = {
  suspender: {
    titulo: 'Suspender',
    boton: 'Sí, suspender',
    Icono: FiPause,
    peligro: true,
    campo: 'Motivo de la suspensión',
    bitacora: 'Suspendió la empresa',
    historial: 'Suspendió',
    clase: 'danger',
    motivos: [
      'Incumplimiento del contrato',
      'El cliente pidió pausar el servicio',
      'Terminación del contrato',
      'Pago reversado o sin fondos',
      'Seguridad: posible acceso no autorizado',
    ],
  },
  reactivar: {
    titulo: 'Reactivar',
    boton: 'Sí, reactivar',
    Icono: FiPlay,
    campo: 'Nota de la reactivación',
    bitacora: 'Reactivó la empresa',
    historial: 'Reactivó',
    clase: 'ok',
  },
  revision: {
    titulo: 'Poner en revisión',
    boton: 'Poner en revisión',
    Icono: FiSearch,
    campo: 'Qué se debe revisar o ajustar',
    bitacora: 'Puso la cuenta en revisión',
    historial: 'En revisión',
    clase: 'warn',
    motivos: ['Documentación incompleta', 'Verificación de los datos del cliente', 'Ajustes al contrato'],
  },
  aprobar: {
    titulo: 'Aprobar revisión',
    boton: 'Aprobar y activar',
    Icono: FiCheck,
    campo: 'Nota de la aprobación',
    bitacora: 'Aprobó la revisión de la cuenta',
    historial: 'Aprobó revisión',
    clase: 'ok',
  },
  historico: {
    titulo: 'Pasar a histórico',
    boton: 'Sí, pasar a histórico',
    Icono: FiArchive,
    peligro: true,
    campo: 'Motivo',
    bitacora: 'Pasó la empresa a histórico',
    historial: 'A histórico',
    clase: 'muted',
    motivos: ['Terminó el contrato y no renovó', 'No volvió a pagar', 'El cliente canceló el servicio'],
  },
  restablecer: {
    titulo: 'Restablecer',
    boton: 'Sí, restablecer',
    Icono: FiRotateCcw,
    campo: 'Motivo',
    bitacora: 'Restableció la empresa del histórico',
    historial: 'Restableció',
    clase: 'info',
    motivos: ['El cliente vuelve a contratar', 'Se archivó por error'],
  },
};

// Confirmación con motivo obligatorio para suspender, reactivar, poner en revisión, aprobar, pasar a histórico
// o restablecer. El motivo queda en la bitácora y en el historial de la cuenta; el cliente lo ve en su web.
export default function EstadoCuentaModal({ empresa: e, accion, onCerrar }) {
  const { cambiarEstadoCuenta, documentos } = usePlataforma();
  const { usuario } = useSesion();
  const { registrar } = useBitacora();
  const a = ACCIONES_CUENTA[accion];
  const faltan = documentosFaltantes(e, documentos);
  const [motivo, setMotivo] = useState(
    accion === 'revision' && faltan.length ? `Documentación incompleta. Falta: ${faltan.join(', ')}.` : '',
  );
  const [conAcceso, setConAcceso] = useState(true);
  const valido = motivo.trim().length >= 10;
  const nombre = e.acronimo || e.nombre;

  const confirmar = () => {
    cambiarEstadoCuenta(e.id, accion, motivo.trim(), usuario.nombre, accion === 'revision' ? conAcceso : false);
    registrar({
      accion: a.bitacora,
      detalle: `${e.nombre} · ${motivo.trim()}${accion === 'revision' ? (conAcceso ? ' · con acceso' : ' · sin acceso') : ''}`,
      antes: accion === 'restablecer' ? 'Histórico' : null,
      despues:
        accion === 'restablecer'
          ? 'En revisión · sin acceso'
          : accion === 'revision'
            ? `En revisión${conAcceso ? '' : ' · sin acceso'}`
            : null,
      empresa: e.id,
    });
    onCerrar();
  };

  const explicacion = {
    suspender: (
      <div className="aviso advertencia">
        La web de {nombre} queda <strong>solo para consultar</strong> y la app de sus trabajadores{' '}
        <strong>deja de registrar</strong>. Los datos no se borran. El cliente verá el motivo arriba en su web.
      </div>
    ),
    reactivar: (
      <div className="aviso info">
        Suspendida desde el {e.suspension?.fecha ? new Date(e.suspension.fecha).toLocaleDateString('es-CO') : '—'} por:{' '}
        <strong>{e.suspension?.motivo ?? 'sin motivo registrado'}</strong>. Al reactivarla, todo vuelve a funcionar.
      </div>
    ),
    revision: (
      <>
        <div className="aviso info">
          La cuenta pasa a <strong>En revisión</strong> hasta que la apruebes. El cliente verá arriba en su web qué debe
          completar.
          {faltan.length > 0 && (
            <>
              {' '}
              Documentos que faltan: <strong>{faltan.join(', ')}</strong>.
            </>
          )}
        </div>
        <div className="opciones-acceso">
          <label className={conAcceso ? 'elegida' : ''}>
            <input type="radio" checked={conAcceso} onChange={() => setConAcceso(true)} />
            <span>
              <strong>Con acceso</strong>
              <small>Sigue usando MiRuta normalmente, solo con el aviso (p. ej., documentación incompleta).</small>
            </span>
          </label>
          <label className={!conAcceso ? 'elegida' : ''}>
            <input type="radio" checked={!conAcceso} onChange={() => setConAcceso(false)} />
            <span>
              <strong>Sin acceso</strong>
              <small>La web queda solo para consultar y la app no registra hasta que apruebes.</small>
            </span>
          </label>
        </div>
      </>
    ),
    aprobar: (
      <div className="aviso info">
        Motivo de la revisión: <strong>{e.revision?.motivo}</strong>. Al aprobar, la cuenta vuelve a{' '}
        <strong>Activas</strong>
        {faltan.length > 0 && <> (ojo: todavía falta {faltan.join(', ')})</>}.
      </div>
    ),
    historico: (
      <div className="aviso advertencia">
        {nombre} sale de la lista de empresas y del selector de empresa. <strong>Los datos se conservan</strong> y la
        puedes restablecer cuando quieras.
      </div>
    ),
    restablecer: (
      <div className="aviso info">
        La empresa pasa a <strong>En revisión · sin acceso</strong>: revisa sus datos, documentos y pago, y apruébala
        para activarla.
      </div>
    ),
  }[accion];

  return (
    <Modal
      titulo={`${a.titulo} · ${nombre}`}
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            <FiX /> Cancelar
          </button>
          <button className={`btn ${a.peligro ? 'peligro' : 'primario'}`} disabled={!valido} onClick={confirmar}>
            <a.Icono /> {a.boton}
          </button>
        </>
      }
    >
      <div className="form-actividad">
        {explicacion}
        {a.motivos && (
          <div className="sugerencias">
            <small className="nota">Motivos frecuentes:</small>
            {a.motivos.map((m) => (
              <button key={m} className="btn peq" onClick={() => setMotivo(m)}>
                {m}
              </button>
            ))}
          </div>
        )}
        <label>
          <span>{a.campo} (obligatorio)</span>
          <textarea rows={3} value={motivo} onChange={(x) => setMotivo(x.target.value)} />
        </label>
        {!valido && <small className="nota">Escribe al menos 10 letras.</small>}
      </div>
    </Modal>
  );
}
