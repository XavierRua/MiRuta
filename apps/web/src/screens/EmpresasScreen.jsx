import { useState } from 'react';
import {
  FiArchive,
  FiCheck,
  FiDollarSign,
  FiLogIn,
  FiPause,
  FiPlay,
  FiPlus,
  FiRotateCcw,
  FiSearch,
} from 'react-icons/fi';
import EmpresaFormModal from '../components/empresas/EmpresaFormModal';
import FichaEmpresa from '../components/empresas/FichaEmpresa';
import PlanesPanel from '../components/empresas/PlanesPanel';
import GastosPanel from '../components/empresas/GastosPanel';
import AvisosPanel, { contarAvisos } from '../components/empresas/AvisosPanel';
import ResumenPanel from '../components/empresas/ResumenPanel';
import PaqueteBasePanel from '../components/empresas/PaqueteBasePanel';
import { SolicitudItem } from '../components/empresas/Solicitudes';
import EstadoCuentaModal from '../components/empresas/EstadoCuentaModal';
import { pesos } from '../config/planes';
import {
  consultaHasta,
  documentosFaltantes,
  estadoEmpresa,
  fechaLarga,
  grupoEmpresa,
  tiempoSuspendida,
  usoEmpresa,
  usePlataforma,
} from '../context/PlataformaContext';
import { useConfig } from '../context/ConfigContext';
import { useSesion } from '../context/SesionContext';
import { useBitacora } from '../context/BitacoraContext';
import { api } from '../services/api';

// Campos que se comparan para dejar en la bitácora qué cambió al editar una empresa
const CAMPOS = {
  tipo: 'Tipo de cliente',
  nombre: 'Nombre o razón social',
  acronimo: 'Nombre corto',
  documento: 'NIT o cédula',
  dv: 'Dígito de verificación',
  direccion: 'Dirección',
  departamento: 'Departamento',
  municipio: 'Municipio',
  correoEmpresa: 'Correo',
  correoFacturacion: 'Correo de facturación',
  telefono: 'Teléfono principal',
};
const texto = (v) => (v && typeof v === 'object' ? Object.values(v).filter(Boolean).join(' · ') : String(v ?? '—'));

// Panel del administrador de la aplicación: empresas (clientes), planes, solicitudes, gastos y avisos.
export default function EmpresasScreen() {
  const plataforma = usePlataforma();
  const { empresas, solicitudes, documentos, planDe, crearEmpresa, editarEmpresa } = plataforma;
  const { guardarLogo } = useConfig();
  const { setEmpresaId, irA } = useSesion();
  const { registrar } = useBitacora();
  const [vista, setVista] = useState('resumen');
  const [editando, setEditando] = useState(null); // empresa o {} para una nueva
  const [ficha, setFicha] = useState(null); // id de la empresa abierta
  const [pestanaFicha, setPestanaFicha] = useState('datos');
  const [buscar, setBuscar] = useState('');
  const [grupo, setGrupo] = useState('activas'); // tarjeta elegida
  const [orden, setOrden] = useState('antiguas'); // suspendidas: más tiempo primero

  const activos = (id) => api.getTrabajadores(id).filter((t) => t.celular).length;
  const cuenta = (...claves) => empresas.filter((e) => claves.includes(estadoEmpresa(e).clave)).length;
  const enGrupo = (g) => empresas.filter((e) => grupoEmpresa(e) === g);
  const pendientes = solicitudes.filter((s) => s.estado === 'pendiente').length;
  const avisos = contarAvisos(plataforma);
  const lista = enGrupo(grupo)
    .filter((e) =>
      `${e.nombre} ${e.acronimo} ${e.documento} ${e.administrador?.nombre}`
        .toLowerCase()
        .includes(buscar.toLowerCase()),
    )
    .sort((a, b) => {
      if (grupo !== 'suspendidas') return 0;
      const da = tiempoSuspendida(a)?.dias ?? 0;
      const db = tiempoSuspendida(b)?.dias ?? 0;
      return orden === 'antiguas' ? db - da : da - db;
    });
  const TARJETAS = [
    [
      'activas',
      'Activas',
      `${cuenta('prueba')} en prueba · ${cuenta('por_vencer', 'gracia')} por vencer o en días adicionales`,
    ],
    ['revision', 'En revisión', 'documentos u otros ajustes pendientes'],
    ['suspendidas', 'Suspendidas', 'a mano, por falta de pago o fin de la prueba'],
    ['historico', 'Histórico', 'clientes que ya no están (datos conservados)'],
  ];
  const accion = (e, a) => setCambioEstado({ empresa: e, accion: a });

  const entrar = (e) => {
    setEmpresaId(e.id);
    registrar({ accion: 'Entró a la empresa', detalle: `${e.nombre} (soporte)`, empresa: e.id });
    setFicha(null);
    irA('mapa');
  };
  const [cambioEstado, setCambioEstado] = useState(null); // { empresa, accion }
  const abrir = (id, pestana) => {
    setVista('empresas');
    setPestanaFicha(pestana ?? 'datos');
    setFicha(id);
  };

  const guardar = (datos, logo) => {
    if (editando.id) {
      const cambios = Object.keys(CAMPOS).filter((k) => String(editando[k] ?? '') !== String(datos[k] ?? ''));
      ['contactos', 'representante'].forEach((k) => {
        if (JSON.stringify(editando[k]) !== JSON.stringify(datos[k])) cambios.push(k);
      });
      if (editando.lat !== datos.lat || editando.lng !== datos.lng) cambios.push('ubicacion');
      editarEmpresa(editando.id, datos);
      if (cambios.length) {
        registrar({
          accion: 'Editó los datos de la empresa',
          detalle: `${datos.nombre} · ${cambios.map((k) => CAMPOS[k] ?? k).join(', ')}`,
          antes: cambios
            .map((k) => `${CAMPOS[k] ?? k}: ${texto(k === 'ubicacion' ? [editando.lat, editando.lng] : editando[k])}`)
            .join(' | '),
          despues: cambios
            .map((k) => `${CAMPOS[k] ?? k}: ${texto(k === 'ubicacion' ? [datos.lat, datos.lng] : datos[k])}`)
            .join(' | '),
          empresa: editando.id,
        });
      }
      if (logo !== undefined) {
        guardarLogo(editando.id, logo);
        registrar({
          accion: logo ? 'Cambió el logo de la empresa' : 'Quitó el logo de la empresa',
          detalle: datos.nombre,
          empresa: editando.id,
        });
      }
    } else {
      const nueva = crearEmpresa(datos);
      if (logo) guardarLogo(nueva.id, logo);
      registrar({
        accion: 'Creó la empresa',
        detalle: `${nueva.nombre} · ${planDe(nueva)?.nombre} · prueba ${nueva.diasPrueba} días · adicionales ${nueva.diasAdicionales} días · administrador ${nueva.administrador.nombre} (${nueva.administrador.correo})`,
        empresa: nueva.id,
      });
    }
    setEditando(null);
  };

  return (
    <div className="pagina">
      <div className="barra">
        <div className="segmentos">
          <button className={vista === 'resumen' ? 'activo' : ''} onClick={() => setVista('resumen')}>
            Resumen
          </button>
          <button className={vista === 'empresas' ? 'activo' : ''} onClick={() => setVista('empresas')}>
            Empresas
          </button>
          <button className={vista === 'planes' ? 'activo' : ''} onClick={() => setVista('planes')}>
            Planes
          </button>
          <button className={vista === 'solicitudes' ? 'activo' : ''} onClick={() => setVista('solicitudes')}>
            Solicitudes{pendientes ? ` (${pendientes})` : ''}
          </button>
          <button className={vista === 'gastos' ? 'activo' : ''} onClick={() => setVista('gastos')}>
            Gastos y resultados
          </button>
          <button className={vista === 'paquete' ? 'activo' : ''} onClick={() => setVista('paquete')}>
            Configuración inicial
          </button>
          <button className={vista === 'avisos' ? 'activo' : ''} onClick={() => setVista('avisos')}>
            Avisos{avisos ? ` (${avisos})` : ''}
          </button>
        </div>
        {vista === 'empresas' && (
          <button className="btn primario" onClick={() => setEditando({})}>
            <FiPlus /> Nueva empresa
          </button>
        )}
      </div>

      {vista === 'empresas' && (
        <>
          <div className="kpis tarjetas-grupo">
            {TARJETAS.map(([id, texto, sub]) => (
              <button
                key={id}
                className={`kpi grupo-${id} ${grupo === id ? 'elegida' : ''}`}
                onClick={() => setGrupo(id)}
              >
                <span>{texto}</span>
                <strong>{enGrupo(id).length}</strong>
                <small>{sub}</small>
              </button>
            ))}
          </div>

          <section className="panel">
            <div className="panel-cab">
              <h2>
                {TARJETAS.find((t) => t[0] === grupo)[1]} ({lista.length})
              </h2>
              {grupo === 'suspendidas' && (
                <select value={orden} onChange={(e) => setOrden(e.target.value)}>
                  <option value="antiguas">Más tiempo suspendidas primero</option>
                  <option value="recientes">Suspendidas más recientemente primero</option>
                </select>
              )}
              <label className="buscar-icono">
                <FiSearch />
                <input
                  value={buscar}
                  onChange={(e) => setBuscar(e.target.value)}
                  placeholder="Nombre, NIT o administrador"
                />
              </label>
            </div>
            <div className="tabla-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Administrador</th>
                    <th>Plan</th>
                    <th>Valor</th>
                    <th>Estado</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((e) => {
                    const est = estadoEmpresa(e);
                    const n = activos(e.id);
                    return (
                      <tr key={e.id}>
                        <td>
                          <button className="enlace" onClick={() => abrir(e.id)}>
                            <strong>{e.acronimo || e.nombre}</strong>
                          </button>
                          <small className="bloque">
                            {e.tipo === 'natural' ? `C.C. ${e.documento}` : `NIT ${e.documento}-${e.dv}`} ·{' '}
                            {e.municipio}
                          </small>
                        </td>
                        <td>
                          {e.administrador?.nombre}
                          <small className="bloque">
                            {e.administrador?.correo} · {e.administrador?.telefono}
                          </small>
                        </td>
                        <td>
                          {planDe(e)?.nombre}
                          <small className={`bloque ${n >= e.planTrabajadores ? 'texto-danger' : ''}`}>
                            {n} de {e.planTrabajadores} trabajadores activos
                          </small>
                        </td>
                        <td>
                          {pesos(e.ciclo === 'anual' ? e.precio?.anual : e.precio?.mensual)}
                          <small className="bloque">{e.ciclo === 'anual' ? 'anual' : 'mensual'}</small>
                        </td>
                        <td>
                          <span className={`chip ${est.clase}`}>{est.texto}</span>
                          {est.hasta && <small className="bloque">hasta el {fechaLarga(est.hasta)}</small>}
                          {grupo === 'activas' && (
                            <small className="bloque">
                              <span
                                className={`chip ${usoEmpresa(e).nivel.clase}`}
                                title={usoEmpresa(e).motivos.join(' · ')}
                              >
                                {usoEmpresa(e).nivel.texto}
                                {usoEmpresa(e).riesgo ? ' · en riesgo' : ''}
                              </span>
                            </small>
                          )}
                          {grupo === 'suspendidas' && tiempoSuspendida(e) && (
                            <small className="bloque texto-danger">
                              {tiempoSuspendida(e).dias === 0
                                ? 'Suspendida hoy'
                                : `Suspendida hace ${tiempoSuspendida(e).dias} ${tiempoSuspendida(e).dias === 1 ? 'día' : 'días'}`}{' '}
                              (desde el {fechaLarga(tiempoSuspendida(e).desde)})
                            </small>
                          )}
                          {grupo === 'suspendidas' && consultaHasta(e) && (
                            <small className="bloque">
                              {consultaHasta(e) >= new Date().toISOString().slice(0, 10)
                                ? `Consulta del administrador hasta el ${fechaLarga(consultaHasta(e))}`
                                : 'Acceso de consulta vencido: nadie de la empresa entra'}
                            </small>
                          )}
                          {e.suspendidaManual && e.suspension?.motivo && (
                            <small className="bloque">{e.suspension.motivo}</small>
                          )}
                          {grupo === 'revision' && (
                            <small className="bloque">
                              {e.revision?.motivo} · desde el {fechaLarga(e.revision?.fecha?.slice(0, 10))}
                            </small>
                          )}
                          {grupo === 'revision' && documentosFaltantes(e, documentos).length > 0 && (
                            <small className="bloque texto-danger">
                              Falta: {documentosFaltantes(e, documentos).join(', ')}
                            </small>
                          )}
                          {grupo === 'historico' && (
                            <small className="bloque">
                              Desde el {fechaLarga(e.historico?.fecha?.slice(0, 10))} · {e.historico?.motivo}
                            </small>
                          )}
                        </td>
                        <td className="acciones-fila">
                          <button
                            className="btn peq"
                            onClick={() => abrir(e.id)}
                            title="Ficha: datos, documentos, administrador, plan y pagos"
                          >
                            <FiDollarSign /> Ficha
                          </button>
                          {grupo === 'activas' && (
                            <>
                              <button
                                className="btn peq"
                                onClick={() => accion(e, 'revision')}
                                title="Poner en revisión (con o sin acceso)"
                              >
                                <FiSearch /> Revisión
                              </button>
                              <button
                                className="btn peq"
                                onClick={() => accion(e, 'suspender')}
                                title="Suspender a mano (pide confirmación y motivo)"
                              >
                                <FiPause /> Suspender
                              </button>
                            </>
                          )}
                          {grupo === 'revision' && (
                            <button
                              className="btn peq"
                              onClick={() => accion(e, 'aprobar')}
                              title="Aprobar la revisión: vuelve a Activas"
                            >
                              <FiCheck /> Aprobar
                            </button>
                          )}
                          {grupo === 'suspendidas' && e.suspendidaManual && (
                            <button
                              className="btn peq"
                              onClick={() => accion(e, 'reactivar')}
                              title="Reactivar la empresa (pide una nota)"
                            >
                              <FiPlay /> Reactivar
                            </button>
                          )}
                          {grupo === 'suspendidas' && (
                            <button
                              className="btn peq"
                              onClick={() => accion(e, 'historico')}
                              title="Pasar a histórico (datos conservados)"
                            >
                              <FiArchive /> Histórico
                            </button>
                          )}
                          {grupo === 'historico' && (
                            <button
                              className="btn peq"
                              onClick={() => accion(e, 'restablecer')}
                              title="Restablecer: pasa a En revisión sin acceso"
                            >
                              <FiRotateCcw /> Restablecer
                            </button>
                          )}
                          <button
                            className="btn peq"
                            onClick={() => entrar(e)}
                            title="Entrar a la empresa (queda en la bitácora)"
                          >
                            <FiLogIn /> Entrar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {lista.length === 0 && (
                    <tr>
                      <td colSpan={6} className="vacio">
                        No hay empresas en esta tarjeta.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <small className="nota">
              Todos los planes tienen todas las funciones; solo cambia el número de trabajadores activos. Sin pago:
              avisos (3 días antes, el último día y al suspender) y días adicionales según cada cliente. Suspendida: los
              trabajadores y los perfiles quedan sin acceso desde el primer día; el administrador de la empresa solo
              consulta y descarga durante los días de consulta (30 por defecto). Histórico: nadie de la empresa entra.
              Los datos no se borran. Cada entrada tuya a una empresa queda en su bitácora.
            </small>
          </section>
        </>
      )}

      {vista === 'resumen' && (
        <ResumenPanel
          onAbrir={abrir}
          onIrA={(v, g) => {
            setVista(v);
            if (g) setGrupo(g);
          }}
        />
      )}
      {vista === 'paquete' && <PaqueteBasePanel />}
      {vista === 'planes' && <PlanesPanel />}
      {vista === 'solicitudes' && (
        <section className="panel">
          <h2>Solicitudes de cambio de administrador</h2>
          {solicitudes.length ? (
            solicitudes.map((s) => (
              <SolicitudItem
                key={s.id}
                solicitud={s}
                empresa={empresas.find((e) => e.id === s.empresaId)}
                puedeResolver
              />
            ))
          ) : (
            <p className="nota">No hay solicitudes.</p>
          )}
        </section>
      )}
      {vista === 'gastos' && <GastosPanel />}
      {vista === 'avisos' && <AvisosPanel onAbrir={abrir} />}

      {ficha && (
        <FichaEmpresa
          empresaId={ficha}
          pestanaInicial={pestanaFicha}
          onCerrar={() => setFicha(null)}
          onEditar={(e) => setEditando(e)}
          onEntrar={entrar}
        />
      )}
      {cambioEstado && (
        <EstadoCuentaModal
          empresa={cambioEstado.empresa}
          accion={cambioEstado.accion}
          onCerrar={() => setCambioEstado(null)}
        />
      )}
      {editando && <EmpresaFormModal empresa={editando} onCerrar={() => setEditando(null)} onGuardar={guardar} />}
    </div>
  );
}
