import { useState } from 'react';
import { FiAlertTriangle, FiEdit2, FiLogIn, FiUserPlus } from 'react-icons/fi';
import Modal from '../Modal';
import MapaSelector from '../MapaSelector';
import DocumentosEmpresa from './DocumentosEmpresa';
import PlanPagos from './PlanPagos';
import HistorialEmpresa from './HistorialEmpresa';
import UsoEmpresa from './UsoEmpresa';
import { SolicitudCambioModal, SolicitudItem, textoAdmin } from './Solicitudes';
import { buscarCoincidencias, estadoEmpresa, fechaLarga, usePlataforma } from '../../context/PlataformaContext';
import { useConfig } from '../../context/ConfigContext';

const PESTANAS = [
  ['datos', 'Datos'],
  ['documentos', 'Documentos'],
  ['administrador', 'Administrador'],
  ['plan', 'Plan y pagos'],
  ['uso', 'Uso'],
  ['historial', 'Historial'],
];

// Datos del cliente (solo lectura)
export function DatosEmpresa({ empresa: e, conCoincidencias }) {
  const { empresas } = usePlataforma();
  const { logos } = useConfig();
  const coincidencias = conCoincidencias ? buscarCoincidencias(e, empresas, e.id) : [];
  const juridica = e.tipo === 'juridica';
  return (
    <div className="datos-empresa">
      <div className="datos-cab">
        <div className="logo-caja">{logos[e.id] ? <img src={logos[e.id]} alt="Logo" /> : <span>Sin logo</span>}</div>
        <div>
          <strong className="nombre-ficha">{e.nombre}</strong>
          <small>
            {e.acronimo} ·{' '}
            {juridica ? `Persona jurídica · NIT ${e.documento}-${e.dv}` : `Persona natural · C.C. ${e.documento}`}
          </small>
        </div>
      </div>
      <dl className="ficha">
        <dt>Dirección</dt>
        <dd>
          {e.direccion}, {e.municipio} ({e.departamento})
        </dd>
        <dt>Correo</dt>
        <dd>{e.correoEmpresa}</dd>
        <dt>Facturación</dt>
        <dd>{e.correoFacturacion}</dd>
        <dt>Teléfono principal</dt>
        <dd>{e.telefono}</dd>
        {(e.contactos ?? [])
          .filter((c) => c.nombre)
          .map((c, i) => [
            <dt key={`t${i}`}>Contacto {i + 1}</dt>,
            <dd key={`d${i}`}>
              {c.nombre} · {c.cargo} · {c.telefono}
            </dd>,
          ])}
        {juridica && (
          <>
            <dt>Representante legal</dt>
            <dd>
              {e.representante?.nombre} · C.C. {e.representante?.cedula} · {e.representante?.correo}
            </dd>
          </>
        )}
        <dt>Cliente desde</dt>
        <dd>{fechaLarga(e.creadaEn)}</dd>
        {e.configInicial && (
          <>
            <dt>Configuración inicial</dt>
            <dd>
              Paquete base copiado el {new Date(e.configInicial.aplicadoEn).toLocaleDateString('es-CO')} (horario{' '}
              {e.configInicial.horario.semana.inicio}–{e.configInicial.horario.semana.fin}, límite{' '}
              {e.configInicial.indicadores.limiteVelocidad} km/h)
            </dd>
          </>
        )}
      </dl>
      {e.lat != null && (
        <div className="mapa-ficha">
          <MapaSelector tipo="obra" alto={200} puntos={[{ lat: e.lat, lng: e.lng, nombre: e.nombre }]} />
        </div>
      )}
      {coincidencias.length > 0 && (
        <div className="aviso advertencia">
          <strong>
            <FiAlertTriangle /> Coincidencias con otras empresas
          </strong>
          <ul className="lista-coincidencias">
            {coincidencias.map((c) => (
              <li key={c.empresa.id}>
                <strong>{c.empresa.acronimo || c.empresa.nombre}</strong>: {c.motivos.join(', ')}.
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Administrador actual, anteriores y solicitudes de cambio
export function AdministradorEmpresa({ empresa: e, esPlataforma }) {
  const { solicitudes } = usePlataforma();
  const [solicitando, setSolicitando] = useState(false);
  const propias = solicitudes.filter((s) => s.empresaId === e.id);
  const pendiente = propias.some((s) => s.estado === 'pendiente');
  return (
    <div className="admin-empresa">
      <div className="panel-mini">
        <span className="texto-suave">Administrador actual</span>
        <strong>{e.administrador?.nombre}</strong>
        <small>
          C.C. {e.administrador?.cedula} · {e.administrador?.cargo} · {e.administrador?.telefono} ·{' '}
          {e.administrador?.correo}
        </small>
      </div>
      <button className="btn" disabled={pendiente} onClick={() => setSolicitando(true)}>
        <FiUserPlus /> Solicitar cambio de administrador
      </button>
      {pendiente && <small className="nota bloque">Ya hay una solicitud pendiente.</small>}

      {(e.adminAnteriores ?? []).length > 0 && (
        <>
          <h3 className="subtitulo">Administradores anteriores</h3>
          <ul className="lista-simple">
            {e.adminAnteriores.map((a, i) => (
              <li key={i}>
                {textoAdmin(a)} · hasta el {fechaLarga(a.hasta)}
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="subtitulo">Solicitudes ({propias.length})</h3>
      {propias.length ? (
        propias.map((s) => <SolicitudItem key={s.id} solicitud={s} empresa={e} puedeResolver={esPlataforma} />)
      ) : (
        <p className="nota">No hay solicitudes.</p>
      )}
      <small className="nota">
        Todo queda en la bitácora por 5 años: quién pidió, cuándo, quién aprobó y quién era el anterior.
      </small>
      {solicitando && <SolicitudCambioModal empresa={e} onCerrar={() => setSolicitando(false)} />}
    </div>
  );
}

// Ficha completa de una empresa para el administrador de la aplicación
export default function FichaEmpresa({ empresaId, pestanaInicial = 'datos', onCerrar, onEditar, onEntrar }) {
  const { empresas } = usePlataforma();
  const [pestana, setPestana] = useState(pestanaInicial);
  const e = empresas.find((x) => x.id === empresaId);
  if (!e) return null;
  const est = estadoEmpresa(e);
  return (
    <Modal
      ancho="grande"
      titulo={
        <>
          {e.acronimo || e.nombre} <span className={`chip ${est.clase}`}>{est.texto}</span>
        </>
      }
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={() => onEditar(e)}>
            <FiEdit2 /> Editar datos
          </button>
          <button className="btn primario" onClick={() => onEntrar(e)}>
            <FiLogIn /> Entrar a la empresa
          </button>
        </>
      }
    >
      <div className="segmentos pestanas-ficha">
        {PESTANAS.map(([id, texto]) => (
          <button key={id} className={pestana === id ? 'activo' : ''} onClick={() => setPestana(id)}>
            {texto}
          </button>
        ))}
      </div>
      {pestana === 'datos' && <DatosEmpresa empresa={e} conCoincidencias />}
      {pestana === 'documentos' && <DocumentosEmpresa empresa={e} esPlataforma />}
      {pestana === 'administrador' && <AdministradorEmpresa empresa={e} esPlataforma />}
      {pestana === 'plan' && <PlanPagos empresa={e} editable />}
      {pestana === 'uso' && <UsoEmpresa empresa={e} />}
      {pestana === 'historial' && <HistorialEmpresa empresa={e} />}
    </Modal>
  );
}
