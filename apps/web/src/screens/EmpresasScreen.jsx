import { useState } from 'react';
import { FiDollarSign, FiLogIn, FiPause, FiPlay, FiPlus, FiSearch } from 'react-icons/fi';
import EmpresaFormModal from '../components/empresas/EmpresaFormModal';
import FichaEmpresa from '../components/empresas/FichaEmpresa';
import PlanesPanel from '../components/empresas/PlanesPanel';
import GastosPanel from '../components/empresas/GastosPanel';
import AvisosPanel, { contarAvisos } from '../components/empresas/AvisosPanel';
import { SolicitudItem } from '../components/empresas/Solicitudes';
import SuspenderModal from '../components/empresas/SuspenderModal';
import { pesos } from '../config/planes';
import { estadoEmpresa, fechaLarga, usePlataforma } from '../context/PlataformaContext';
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
  const { empresas, solicitudes, planDe, crearEmpresa, editarEmpresa } = plataforma;
  const { guardarLogo } = useConfig();
  const { setEmpresaId, irA } = useSesion();
  const { registrar } = useBitacora();
  const [vista, setVista] = useState('empresas');
  const [editando, setEditando] = useState(null); // empresa o {} para una nueva
  const [ficha, setFicha] = useState(null); // id de la empresa abierta
  const [pestanaFicha, setPestanaFicha] = useState('datos');
  const [buscar, setBuscar] = useState('');

  const activos = (id) => api.getTrabajadores(id).filter((t) => t.celular).length;
  const cuenta = (...claves) => empresas.filter((e) => claves.includes(estadoEmpresa(e).clave)).length;
  const pendientes = solicitudes.filter((s) => s.estado === 'pendiente').length;
  const avisos = contarAvisos(plataforma);
  const lista = empresas.filter((e) =>
    `${e.nombre} ${e.acronimo} ${e.documento} ${e.administrador?.nombre}`.toLowerCase().includes(buscar.toLowerCase()),
  );

  const entrar = (e) => {
    setEmpresaId(e.id);
    registrar({ accion: 'Entró a la empresa', detalle: `${e.nombre} (soporte)`, empresa: e.id });
    setFicha(null);
    irA('mapa');
  };
  const [suspendiendo, setSuspendiendo] = useState(null); // empresa a suspender o reactivar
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
          <div className="kpis">
            <div className="kpi">
              <span>Empresas</span>
              <strong>{empresas.length}</strong>
            </div>
            <div className="kpi">
              <span>En prueba gratis</span>
              <strong>{cuenta('prueba')}</strong>
            </div>
            <div className="kpi">
              <span>Por vencer o días adicionales</span>
              <strong className={cuenta('por_vencer', 'gracia') ? 'texto-danger' : ''}>
                {cuenta('por_vencer', 'gracia')}
              </strong>
            </div>
            <div className="kpi">
              <span>Suspendidas</span>
              <strong>{cuenta('suspendida')}</strong>
            </div>
          </div>

          <section className="panel">
            <div className="panel-cab">
              <h2>Empresas ({lista.length})</h2>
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
                          {e.suspendidaManual && e.suspension?.motivo && (
                            <small className="bloque texto-danger">{e.suspension.motivo}</small>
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
                          {e.suspendidaManual ? (
                            <button
                              className="btn peq"
                              onClick={() => setSuspendiendo(e)}
                              title="Reactivar la empresa (pide una nota)"
                            >
                              <FiPlay /> Reactivar
                            </button>
                          ) : (
                            <button
                              className="btn peq"
                              onClick={() => setSuspendiendo(e)}
                              title="Suspender a mano (pide confirmación y motivo)"
                            >
                              <FiPause /> Suspender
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
                </tbody>
              </table>
            </div>
            <small className="nota">
              Todos los planes tienen todas las funciones; solo cambia el número de trabajadores activos. Sin pago:
              avisos (3 días antes, el último día y al suspender), días adicionales según cada cliente y luego
              suspensión (la web queda solo para consultar y la app no registra; los datos no se borran). Cada entrada a
              una empresa queda en su bitácora.
            </small>
          </section>
        </>
      )}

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
      {suspendiendo && <SuspenderModal empresa={suspendiendo} onCerrar={() => setSuspendiendo(null)} />}
      {editando && <EmpresaFormModal empresa={editando} onCerrar={() => setEditando(null)} onGuardar={guardar} />}
    </div>
  );
}
