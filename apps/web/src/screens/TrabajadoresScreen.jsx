import { useState } from 'react';
import { FiPlus, FiCheckCircle, FiAlertCircle, FiSmartphone } from 'react-icons/fi';
import CelularModal from '../components/CelularModal';
import Avatar from '../components/Avatar';
import FotoInput from '../components/FotoInput';
import Modal from '../components/Modal';
import { estadoInfo } from '../constants/estados';
import { useEmpresa } from '../hooks/useEmpresa';
import { usePlataforma } from '../context/PlataformaContext';
import { usePermisos } from '../context/PermisosContext';
import { useSesion } from '../context/SesionContext';

const VACIO = {
  nombres: '',
  apellidos: '',
  cedula: '',
  telefono: '',
  correo: '',
  cargo: '',
  grupo: '',
  horario: 'Diurno lunes a sábado',
  vehiculoPlaca: '',
};
const esCorreo = (c) => /^\S+@\S+\.\S+$/.test(String(c ?? '').trim());

// Todos los empleados de la empresa: los que usan la app (el GPS los sigue) y los que entran a la web (jefes,
// coordinadores, SG-SST…). Aquí se crean y quedan SIN PERFIL; el perfil se asigna en "Perfiles y permisos".
export default function TrabajadoresScreen() {
  const [nuevo, setNuevo] = useState(false);
  const [celularDe, setCelularDe] = useState(null);
  const [creado, setCreado] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [filtroGrupo, setFiltroGrupo] = useState('');
  const { trabajadores: conApp, vehiculos, empresaId } = useEmpresa();
  const { personas, perfiles, misGrupos, gruposEmpresa, crearEmpleado } = usePermisos();
  const { irA } = useSesion();
  const { empresas } = usePlataforma();
  // Datos de la app (estado, celular…) de los que la usan; los demás se muestran con lo que tienen
  const datosApp = Object.fromEntries(conApp.map((t) => [t.id, t]));
  const lista = personas
    .map((p) => ({ ...p, ...(datosApp[p.id] ?? {}) }))
    .filter((p) => !misGrupos || (p.grupo && misGrupos.includes(p.grupo)))
    .filter((p) => !filtroGrupo || p.grupo === filtroGrupo)
    .filter((p) =>
      `${p.nombres} ${p.apellidos} ${p.cedula ?? ''} ${p.vehiculoPlaca ?? ''} ${p.cargo ?? ''}`
        .toLowerCase()
        .includes(buscar.toLowerCase()),
    );
  const nombrePerfil = (id) => perfiles.find((p) => p.id === id)?.nombre;
  // Trabajador activo = tiene un celular vinculado. El plan solo limita cuántos puede haber.
  const plan = empresas.find((e) => e.id === empresaId)?.planTrabajadores ?? 0;
  const activos = conApp.filter((t) => t.celular).length;
  const sinCupo = plan > 0 && activos >= plan;
  return (
    <div className="pagina">
      <div className={`cupo-plan ${sinCupo ? 'lleno' : ''}`}>
        <FiSmartphone />
        <span>
          <strong>
            {activos} de {plan}
          </strong>{' '}
          trabajadores activos en el plan
          {sinCupo && ' · plan completo: no se pueden activar más celulares'}
        </span>
      </div>
      <div className="barra">
        <input
          className="buscar"
          placeholder="Buscar por nombre, cédula, cargo o placa…"
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
        />
        <select value={filtroGrupo} onChange={(e) => setFiltroGrupo(e.target.value)}>
          <option value="">Todos los grupos</option>
          {gruposEmpresa.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <button className="btn primario" onClick={() => setNuevo(true)}>
          <FiPlus /> Nuevo trabajador
        </button>
      </div>

      <section className="panel tabla-scroll">
        <table>
          <thead>
            <tr>
              <th>Trabajador</th>
              <th>Cédula</th>
              <th>Cargo</th>
              <th>Perfil</th>
              <th>Grupo</th>
              <th>Vehículo</th>
              <th>Horario</th>
              <th>Autorización</th>
              <th>Celular</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((t) => (
              <tr key={t.id}>
                <td>
                  <div className="celda-persona">
                    <Avatar nombres={t.nombres} apellidos={t.apellidos} foto={t.foto} tam={36} />
                    <div>
                      <strong>
                        {t.nombres} {t.apellidos}
                      </strong>
                      <small>{t.telefono}</small>
                    </div>
                  </div>
                </td>
                <td>{t.cedula}</td>
                <td>{t.cargo}</td>
                <td>
                  {t.perfilId ? (
                    <span className="chip muted">{nombrePerfil(t.perfilId)}</span>
                  ) : (
                    <button className="chip danger chip-filtro" onClick={() => irA('perfiles')} title="Asignar perfil">
                      Sin perfil
                    </button>
                  )}
                </td>
                <td>{t.grupo ?? '—'}</td>
                <td>{t.vehiculoPlaca || '—'}</td>
                <td>
                  <small>{t.horario ?? '—'}</small>
                </td>
                <td>
                  {!t.usaApp ? (
                    '—'
                  ) : t.consentimiento ? (
                    <span className="chip ok">
                      <FiCheckCircle /> Firmada v1.1
                    </span>
                  ) : (
                    <span className="chip warn">
                      <FiAlertCircle /> Pendiente
                    </span>
                  )}
                </td>
                <td>
                  {!t.usaApp ? (
                    <small className="nota">{t.usaWeb ? 'Solo web' : 'Sin acceso'}</small>
                  ) : (
                    <button className="celda-celular" onClick={() => setCelularDe(t)} title="Gestionar celular">
                      <FiSmartphone />
                      {t.celular ? (
                        <span>
                          {t.celular.modelo}
                          <small className="bloque">
                            desde {new Date(t.celular.vinculadoEn + 'T00:00').toLocaleDateString('es-CO')}
                          </small>
                        </span>
                      ) : (
                        <span className="chip warn">Sin activar</span>
                      )}
                    </button>
                  )}
                </td>
                <td>
                  {estadoInfo[t.estado] ? (
                    <span className={`chip ${estadoInfo[t.estado].clase}`}>{estadoInfo[t.estado].texto}</span>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
            {lista.length === 0 && (
              <tr>
                <td colSpan={11} className="nota">
                  No hay personas con este filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {celularDe && <CelularModal trabajador={celularDe} sinCupo={sinCupo} onCerrar={() => setCelularDe(null)} />}

      {nuevo && (
        <NuevoTrabajador
          vehiculos={vehiculos}
          grupos={gruposEmpresa}
          personas={personas}
          onCerrar={() => setNuevo(false)}
          onGuardar={(datos) => {
            crearEmpleado(datos);
            setNuevo(false);
            setCreado(datos);
          }}
        />
      )}
      {creado && (
        <Modal
          titulo="Trabajador creado"
          onCerrar={() => setCreado(null)}
          pie={
            <>
              <button className="btn" onClick={() => setCreado(null)}>
                Después
              </button>
              <button
                className="btn primario"
                onClick={() => {
                  setCreado(null);
                  irA('perfiles');
                }}
              >
                Ir a Perfiles y permisos
              </button>
            </>
          }
        >
          <p>
            <strong>
              {creado.nombres} {creado.apellidos}
            </strong>{' '}
            quedó creado <strong>sin perfil</strong>: todavía no puede entrar a la app ni a la web.
          </p>
          <p className="nota">
            Ve a Perfiles y permisos, elige su perfil (por ejemplo Trabajador, SG-SST o Jefe) y agrégalo con “Agregar
            persona a este perfil”.
          </p>
        </Modal>
      )}
    </div>
  );
}

// Formulario de un empleado nuevo (queda sin perfil)
function NuevoTrabajador({ vehiculos, grupos, personas, onCerrar, onGuardar }) {
  const [v, setV] = useState({ ...VACIO, grupo: grupos[0] ?? '' });
  const [intento, setIntento] = useState(false);
  const campo = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const cedula = v.cedula.replace(/\D/g, '');
  const mismaCedula = (p) => String(p.cedula ?? '').replace(/\D/g, '') === cedula;
  const errores = [
    v.nombres.trim().length < 2 && 'los nombres',
    v.apellidos.trim().length < 2 && 'los apellidos',
    cedula.length < 6 && 'la cédula',
    cedula.length >= 6 && personas.some(mismaCedula) && 'otra cédula (esa ya está registrada)',
    v.telefono.replace(/\D/g, '').length < 7 && 'el teléfono',
    v.correo.trim() && !esCorreo(v.correo) && 'un correo válido',
    v.correo.trim() &&
      personas.some((p) => p.correo && p.correo.toLowerCase() === v.correo.trim().toLowerCase()) &&
      'otro correo (ese ya lo usa alguien)',
    !v.cargo.trim() && 'el cargo',
  ].filter(Boolean);
  const guardar = () => {
    setIntento(true);
    if (errores.length) return;
    onGuardar({
      ...v,
      cedula,
      nombres: v.nombres.trim(),
      apellidos: v.apellidos.trim(),
      correo: v.correo.trim().toLowerCase(),
      cargo: v.cargo.trim(),
      vehiculoPlaca: v.vehiculoPlaca || null,
    });
  };
  return (
    <Modal
      titulo="Registrar trabajador"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn primario" onClick={guardar}>
            Guardar trabajador
          </button>
        </>
      }
    >
      <div className="form-foto">
        <FotoInput texto="Foto del trabajador" redonda />
        <p className="nota">La foto solo se usa para identificar al trabajador. No se aplica reconocimiento facial.</p>
      </div>

      <h3>Datos personales</h3>
      <div className="grid-form">
        <label>
          Nombres
          <input value={v.nombres} onChange={campo('nombres')} />
        </label>
        <label>
          Apellidos
          <input value={v.apellidos} onChange={campo('apellidos')} />
        </label>
        <label>
          Cédula
          <input value={v.cedula} onChange={campo('cedula')} inputMode="numeric" />
        </label>
        <label>
          Fecha de nacimiento
          <input type="date" />
        </label>
        <label>
          Celular
          <input value={v.telefono} onChange={campo('telefono')} inputMode="tel" />
        </label>
        <label>
          Correo (obligatorio si va a entrar a la web)
          <input type="email" value={v.correo} onChange={campo('correo')} placeholder="nombre@empresa.com" />
        </label>
        <label className="col2">
          Dirección
          <input />
        </label>
      </div>

      <h3>Datos laborales</h3>
      <div className="grid-form">
        <label>
          Cargo
          <input value={v.cargo} onChange={campo('cargo')} placeholder="Ej.: Mensajero, Auxiliar SG-SST" />
        </label>
        <label>
          Fecha de ingreso
          <input type="date" />
        </label>
        <label>
          Grupo
          <select value={v.grupo} onChange={campo('grupo')}>
            <option value="">Sin grupo</option>
            {grupos.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label>
          Horario
          <select value={v.horario} onChange={campo('horario')}>
            <option>Diurno lunes a sábado</option>
            <option>Diurno lunes a viernes</option>
            <option>Turno tarde</option>
            <option>Fin de semana</option>
          </select>
        </label>
        <label>
          Vehículo asignado
          <select value={v.vehiculoPlaca} onChange={campo('vehiculoPlaca')}>
            <option value="">Sin vehículo</option>
            {vehiculos.map((x) => (
              <option key={x.placa} value={x.placa}>
                {x.placa} · {x.marca}
              </option>
            ))}
          </select>
        </label>
      </div>

      <h3>Salud y emergencia</h3>
      <div className="grid-form">
        <label>
          EPS
          <input />
        </label>
        <label>
          ARL
          <input />
        </label>
        <label>
          Tipo de sangre
          <select>
            <option>O+</option>
            <option>O-</option>
            <option>A+</option>
            <option>A-</option>
            <option>B+</option>
            <option>B-</option>
            <option>AB+</option>
            <option>AB-</option>
          </select>
        </label>
        <label>
          Contacto de emergencia
          <input placeholder="Nombre" />
        </label>
        <label>
          Teléfono de emergencia
          <input />
        </label>
      </div>

      <h3>Licencia de conducción</h3>
      <div className="grid-form">
        <label>
          Categoría
          <select>
            <option>A2 (moto)</option>
            <option>B1</option>
            <option>C1</option>
          </select>
        </label>
        <label>
          Vencimiento
          <input type="date" />
        </label>
      </div>

      <div className="aviso info">
        Queda <strong>sin perfil</strong>: no podrá entrar a la app ni a la web hasta que le asignes uno en Perfiles y
        permisos. El perfil decide si usa la app (el GPS lo sigue), la web o las dos.
      </div>
      <div className="aviso">
        Al primer ingreso a la app, el trabajador deberá aceptar la autorización de tratamiento de datos y
        geolocalización (Ley 1581 de 2012). El rastreo se activa automáticamente solo dentro de su horario.
      </div>
      {intento && errores.length > 0 && <div className="aviso error">Falta o está mal: {errores.join(', ')}.</div>}
    </Modal>
  );
}
