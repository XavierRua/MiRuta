import { useState } from 'react';
import { FiCheck, FiPaperclip, FiX } from 'react-icons/fi';
import Modal from '../Modal';
import { usePlataforma } from '../../context/PlataformaContext';
import { useSesion } from '../../context/SesionContext';
import { useBitacora } from '../../context/BitacoraContext';
import { descargarArchivo, guardarArchivo, nuevoIdArchivo } from '../../utils/archivosDemo';

const VACIO = { nombre: '', cedula: '', cargo: '', telefono: '', correo: '' };
const esCorreo = (c) => /^\S+@\S+\.\S+$/.test(String(c ?? '').trim());
const fechaHora = (iso) =>
  iso
    ? new Date(iso).toLocaleString('es-CO', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '—';
export const textoAdmin = (a) => (a ? `${a.nombre} · C.C. ${a.cedula} · ${a.cargo}` : '—');

// Correos con los que se acepta un correo como soporte: el del representante legal y el de la empresa registrados
export const correosAutorizados = (e) =>
  [e.representante?.correo, e.correoEmpresa]
    .map((c) =>
      String(c ?? '')
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);

// Campos del administrador (nombre, cédula, cargo, teléfono y correo)
export function CamposAdministrador({ valor, onCambio }) {
  const campo = (k) => (e) => onCambio({ ...valor, [k]: e.target.value });
  return (
    <div className="grid-form">
      <label>
        Nombre completo
        <input value={valor.nombre} onChange={campo('nombre')} />
      </label>
      <label>
        Cédula
        <input value={valor.cedula} onChange={campo('cedula')} inputMode="numeric" />
      </label>
      <label>
        Cargo
        <input value={valor.cargo} onChange={campo('cargo')} />
      </label>
      <label>
        Teléfono
        <input value={valor.telefono} onChange={campo('telefono')} />
      </label>
      <label className="col2">
        Correo (con él entra a la web)
        <input value={valor.correo} onChange={campo('correo')} placeholder="nombre@empresa.com" />
      </label>
    </div>
  );
}
export const erroresAdministrador = (a) =>
  [
    a.nombre.trim().length < 5 && 'el nombre del administrador',
    String(a.cedula).replace(/\D/g, '').length < 6 && 'su cédula',
    !a.cargo.trim() && 'su cargo',
    String(a.telefono).replace(/\D/g, '').length < 7 && 'su teléfono',
    !esCorreo(a.correo) && 'un correo válido',
  ].filter(Boolean);

// Solicitud de cambio de administrador: la hace el administrador actual (o el de la aplicación a nombre del
// cliente). Soporte obligatorio: carta firmada por el representante legal, o correo enviado desde el correo
// registrado del representante o de la empresa.
export function SolicitudCambioModal({ empresa, onCerrar }) {
  const { crearSolicitud } = usePlataforma();
  const { usuario } = useSesion();
  const { registrar } = useBitacora();
  const [nuevo, setNuevo] = useState(VACIO);
  const [motivo, setMotivo] = useState('');
  const [tipo, setTipo] = useState('carta');
  const [remitente, setRemitente] = useState('');
  const [archivo, setArchivo] = useState(null);

  const autorizados = correosAutorizados(empresa);
  const correoValido = autorizados.includes(remitente.trim().toLowerCase());
  const faltan = [
    ...erroresAdministrador(nuevo),
    motivo.trim().length < 10 && 'el motivo (mínimo 10 letras)',
    tipo === 'correo' && !correoValido && 'un correo remitente registrado',
    !archivo && (tipo === 'carta' ? 'la carta firmada' : 'el correo (PDF o captura)'),
  ].filter(Boolean);

  const enviar = async () => {
    const archivoId = nuevoIdArchivo();
    await guardarArchivo(archivoId, archivo).catch(() => {});
    const sol = crearSolicitud(
      empresa.id,
      {
        nuevo,
        motivo: motivo.trim(),
        soporte: {
          tipo,
          archivo: archivo.name,
          archivoId,
          correoRemitente: tipo === 'correo' ? remitente.trim() : null,
        },
      },
      usuario.nombre,
    );
    registrar({
      accion: 'Solicitó cambio de administrador',
      detalle: `${empresa.nombre} · ${motivo.trim()}`,
      antes: textoAdmin(sol.anterior),
      despues: textoAdmin(nuevo),
      empresa: empresa.id,
    });
    onCerrar(true);
  };

  return (
    <Modal
      titulo={`Cambio de administrador · ${empresa.acronimo || empresa.nombre}`}
      onCerrar={() => onCerrar(false)}
      pie={
        <>
          <button className="btn" onClick={() => onCerrar(false)}>
            <FiX /> Cancelar
          </button>
          <button className="btn primario" disabled={faltan.length > 0} onClick={enviar}>
            <FiCheck /> Enviar solicitud
          </button>
        </>
      }
    >
      <div className="form-actividad">
        <div className="aviso info">
          El cambio no se aplica de inmediato: lo aprueba el administrador de MiRuta. Al aprobarlo,{' '}
          {empresa.administrador?.nombre} pierde el acceso y el nuevo administrador recibe su invitación.
        </div>
        <h3 className="subtitulo">Nuevo administrador</h3>
        <CamposAdministrador valor={nuevo} onCambio={setNuevo} />
        <label>
          <span>Motivo del cambio</span>
          <textarea rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </label>
        <h3 className="subtitulo">Soporte (obligatorio)</h3>
        <div className="segmentos">
          <button className={tipo === 'carta' ? 'activo' : ''} onClick={() => setTipo('carta')}>
            Carta firmada por el representante legal
          </button>
          <button className={tipo === 'correo' ? 'activo' : ''} onClick={() => setTipo('correo')}>
            Correo electrónico
          </button>
        </div>
        {tipo === 'correo' && (
          <label>
            <span>¿Desde qué correo llegó la solicitud?</span>
            <input value={remitente} onChange={(e) => setRemitente(e.target.value)} placeholder={autorizados[0]} />
            {remitente && !correoValido && (
              <small className="texto-danger">
                Ese correo no está registrado como del representante legal o de la empresa ({autorizados.join(' o ')}).
                Pide la carta firmada.
              </small>
            )}
          </label>
        )}
        <label>
          <span>{tipo === 'carta' ? 'Carta firmada (PDF o foto)' : 'Correo recibido (PDF o captura de pantalla)'}</span>
          <input type="file" accept=".pdf,image/*" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
        </label>
        {faltan.length > 0 && <small className="nota">Falta: {faltan.join(', ')}.</small>}
      </div>
    </Modal>
  );
}

// Una solicitud, con aprobar / rechazar para el administrador de la aplicación
export function SolicitudItem({ solicitud: s, empresa, puedeResolver }) {
  const { resolverSolicitud } = usePlataforma();
  const { usuario } = useSesion();
  const { registrar } = useBitacora();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const estado = {
    pendiente: { texto: 'Pendiente', clase: 'warn' },
    aprobada: { texto: 'Aprobada', clase: 'ok' },
    rechazada: { texto: 'Rechazada', clase: 'danger' },
  }[s.estado];

  const resolver = (aprobar) => {
    resolverSolicitud(s.id, aprobar, motivo.trim(), usuario.nombre);
    registrar({
      accion: aprobar ? 'Aprobó el cambio de administrador' : 'Rechazó el cambio de administrador',
      detalle: `${empresa?.nombre} · solicitada por ${s.solicitadaPor}${aprobar ? '' : ` · motivo: ${motivo.trim()}`}`,
      antes: textoAdmin(s.anterior),
      despues: aprobar ? textoAdmin(s.nuevo) : textoAdmin(s.anterior),
      empresa: s.empresaId,
    });
  };

  return (
    <div className="solicitud">
      <div className="solicitud-cab">
        <strong>{empresa?.acronimo || empresa?.nombre}</strong>
        <span className={`chip ${estado.clase}`}>{estado.texto}</span>
      </div>
      <dl className="solicitud-datos">
        <dt>Solicitó</dt>
        <dd>
          {s.solicitadaPor} · {fechaHora(s.creadaEn)}
        </dd>
        <dt>Administrador actual</dt>
        <dd>{textoAdmin(s.anterior)}</dd>
        <dt>Nuevo administrador</dt>
        <dd>
          {textoAdmin(s.nuevo)}
          <small className="bloque">
            {s.nuevo.telefono} · {s.nuevo.correo}
          </small>
        </dd>
        <dt>Motivo</dt>
        <dd>{s.motivo}</dd>
        <dt>Soporte</dt>
        <dd>
          <FiPaperclip /> {s.soporte.tipo === 'carta' ? 'Carta firmada' : `Correo desde ${s.soporte.correoRemitente}`} ·{' '}
          <button
            className="enlace"
            title="Descargar"
            onClick={() => descargarArchivo(s.soporte.archivoId, s.soporte.archivo)}
          >
            {s.soporte.archivo}
          </button>
        </dd>
        {s.estado !== 'pendiente' && (
          <>
            <dt>{s.estado === 'aprobada' ? 'Aprobó' : 'Rechazó'}</dt>
            <dd>
              {s.resueltaPor} · {fechaHora(s.resueltaEn)}
              {s.motivoRechazo && <small className="bloque">Motivo: {s.motivoRechazo}</small>}
            </dd>
          </>
        )}
      </dl>
      {puedeResolver && s.estado === 'pendiente' && (
        <div className="botones">
          {rechazando ? (
            <>
              <input
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Motivo del rechazo"
                className="crece"
              />
              <button className="btn" onClick={() => setRechazando(false)}>
                Cancelar
              </button>
              <button className="btn peligro" disabled={motivo.trim().length < 5} onClick={() => resolver(false)}>
                <FiX /> Rechazar
              </button>
            </>
          ) : (
            <>
              <button className="btn" onClick={() => setRechazando(true)}>
                <FiX /> Rechazar
              </button>
              <button
                className="btn primario"
                onClick={() => {
                  if (
                    window.confirm(
                      `¿Aprobar? ${s.anterior?.nombre} pierde el acceso ahora y ${s.nuevo.nombre} recibe la invitación.`,
                    )
                  )
                    resolver(true);
                }}
              >
                <FiCheck /> Aprobar
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
