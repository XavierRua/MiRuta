import { useState } from 'react';
import { FiCopy, FiPlus, FiSmartphone, FiMonitor, FiTrash2, FiUsers, FiX, FiCheck } from 'react-icons/fi';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';
import { PERMISOS_APP, PERMISOS_WEB, catalogoAgrupado } from '../config/permisos';
import { usePermisos } from '../context/PermisosContext';

// Perfiles de la empresa (permiso web.perfiles.gestionar; el administrador siempre puede).
// Cada perfil enciende permisos del catálogo: lo que la persona ve y hace en el celular (app) y en la web.
// Cada persona tiene UN solo perfil. Las empresas arrancan con las plantillas SG-SST y Trabajador.
export default function PerfilesScreen() {
  const { perfiles, personas, crearPerfil, editarPerfil, eliminarPerfil, cambiarPermiso, cambiarGrupo, asignar } =
    usePermisos();
  const [elegido, setElegido] = useState(perfiles[0]?.id);
  const [nuevo, setNuevo] = useState(false);
  const [aviso, setAviso] = useState(null);
  const perfil = perfiles.find((p) => p.id === elegido) ?? perfiles[0];
  const catalogo = catalogoAgrupado();
  const conteo = (id) => personas.filter((x) => x.perfilId === id).length;
  const sinPerfil = personas.filter((x) => !x.perfilId);

  if (!perfil) return null;
  const suyas = personas.filter((x) => x.perfilId === perfil.id);
  const otras = personas.filter((x) => x.perfilId !== perfil.id);
  const nApp = perfil.permisos.filter((c) => PERMISOS_APP[c]).length;
  const nWeb = perfil.permisos.filter((c) => PERMISOS_WEB[c]).length;

  return (
    <div className="pagina perfiles">
      <div className="perfiles-grid">
        {/* Lista de perfiles */}
        <section className="panel lista-perfiles">
          <div className="barra-mini">
            <h2>Perfiles ({perfiles.length})</h2>
            <button className="btn peq primario" onClick={() => setNuevo(true)}>
              <FiPlus /> Nuevo
            </button>
          </div>
          <ul>
            {perfiles.map((p) => (
              <li key={p.id}>
                <button className={p.id === perfil.id ? 'activo' : ''} onClick={() => setElegido(p.id)}>
                  <strong>{p.nombre}</strong>
                  <small>
                    {p.plantilla ? 'Plantilla · ' : ''}
                    {conteo(p.id)} {conteo(p.id) === 1 ? 'persona' : 'personas'} · {p.permisos.length} permisos
                  </small>
                </button>
              </li>
            ))}
          </ul>
          {sinPerfil.length > 0 && (
            <div className="aviso error">{sinPerfil.length} persona(s) sin perfil: asígnales uno.</div>
          )}
          <small className="nota">
            El administrador de la empresa no necesita perfil: siempre tiene todos los permisos.
          </small>
        </section>

        {/* Perfil elegido */}
        <div className="detalle-perfil">
          <section className="panel">
            <div className="cab-perfil">
              {/* Se guarda al salir del campo (así la bitácora registra el nombre final, no cada letra) */}
              <input
                key={`n-${perfil.id}`}
                className="nombre-perfil"
                defaultValue={perfil.nombre}
                onBlur={(e) => e.target.value.trim() && editarPerfil(perfil.id, { nombre: e.target.value.trim() })}
              />
              <div className="barra-mini">
                <button
                  className="btn peq"
                  onClick={() => {
                    const p = crearPerfil({ nombre: `${perfil.nombre} (copia)`, copiarDe: perfil.id });
                    setElegido(p.id);
                  }}
                >
                  <FiCopy /> Duplicar
                </button>
                <button
                  className="btn peq"
                  onClick={() => {
                    if (eliminarPerfil(perfil.id)) {
                      setElegido(perfiles.find((p) => p.id !== perfil.id)?.id);
                      setAviso(null);
                    } else setAviso('Antes de eliminar este perfil, pasa sus personas a otro perfil.');
                  }}
                >
                  <FiTrash2 /> Eliminar
                </button>
              </div>
            </div>
            <input
              key={`d-${perfil.id}`}
              className="descripcion-perfil"
              defaultValue={perfil.descripcion ?? ''}
              placeholder="Para qué es este perfil"
              onBlur={(e) => editarPerfil(perfil.id, { descripcion: e.target.value })}
            />
            {aviso && <div className="aviso error">{aviso}</div>}
            <div className="resumen-perfil">
              <span className="chip info">
                <FiSmartphone /> {nApp} en el celular
              </span>
              <span className="chip morado">
                <FiMonitor /> {nWeb} en la web
              </span>
              {perfil.plantilla && <span className="chip muted">Viene de la plantilla {perfil.nombre}</span>}
            </div>
          </section>

          {/* Personas con este perfil */}
          <section className="panel">
            <h2>
              <FiUsers /> Personas con este perfil ({suyas.length})
            </h2>
            <ul className="personas-perfil">
              {suyas.map((x) => (
                <li key={x.id}>
                  <Avatar nombres={x.nombres} apellidos={x.apellidos} foto={x.foto} tam={28} />
                  <span>
                    {x.nombres} {x.apellidos}
                    <small className="bloque">{x.tipo}</small>
                  </span>
                  <select
                    value={x.perfilId ?? ''}
                    onChange={(e) => asignar(x.id, e.target.value)}
                    title="Cambiar perfil"
                  >
                    {perfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
              {suyas.length === 0 && <li className="nota">Nadie tiene este perfil todavía.</li>}
            </ul>
            {otras.length > 0 && (
              <label className="asignar-persona">
                <span>Asignar este perfil a:</span>
                <select value="" onChange={(e) => e.target.value && asignar(e.target.value, perfil.id)}>
                  <option value="">Elegir persona…</option>
                  {otras.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.nombres} {x.apellidos} — hoy:{' '}
                      {perfiles.find((p) => p.id === x.perfilId)?.nombre ?? 'sin perfil'}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <small className="nota">Cada persona tiene un solo perfil: al asignarle este, deja el que tenía.</small>
          </section>

          {/* Permisos del perfil */}
          {Object.entries(catalogo).map(([dondeTexto, grupos]) => (
            <section key={dondeTexto} className="panel">
              <h2>
                {dondeTexto.includes('celular') ? <FiSmartphone /> : <FiMonitor />} {dondeTexto}
              </h2>
              {Object.entries(grupos).map(([grupo, claves]) => {
                const todos = claves.every((c) => perfil.permisos.includes(c));
                const catalogoDe = dondeTexto.includes('celular') ? PERMISOS_APP : PERMISOS_WEB;
                return (
                  <div key={grupo} className="grupo-permisos">
                    <div className="grupo-cab">
                      <strong>{grupo}</strong>
                      <button className="btn peq" onClick={() => cambiarGrupo(perfil.id, claves, !todos)}>
                        {todos ? 'Apagar todo' : 'Encender todo'}
                      </button>
                    </div>
                    {claves.map((c) => (
                      <label key={c} className="fila-permiso">
                        <span>
                          {catalogoDe[c].texto}
                          <small className="bloque clave">{c}</small>
                        </span>
                        <span className="interruptor">
                          <input
                            type="checkbox"
                            checked={perfil.permisos.includes(c)}
                            onChange={(e) => cambiarPermiso(perfil.id, c, e.target.checked)}
                          />
                          <span />
                        </span>
                      </label>
                    ))}
                  </div>
                );
              })}
            </section>
          ))}
          <small className="nota">
            Cada cambio queda en la bitácora. Con Supabase, el servidor también revisa estos permisos: ocultar un botón
            no basta para usar una función.
          </small>
        </div>
      </div>

      {nuevo && (
        <NuevoPerfil
          perfiles={perfiles}
          onCerrar={() => setNuevo(false)}
          onCrear={(datos) => {
            const p = crearPerfil(datos);
            setElegido(p.id);
            setNuevo(false);
          }}
        />
      )}
    </div>
  );
}

function NuevoPerfil({ perfiles, onCerrar, onCrear }) {
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [copiarDe, setCopiarDe] = useState('');
  return (
    <Modal
      titulo="Nuevo perfil"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            <FiX /> Cancelar
          </button>
          <button
            className="btn primario"
            disabled={!nombre.trim()}
            onClick={() => onCrear({ nombre: nombre.trim(), descripcion: descripcion.trim(), copiarDe })}
          >
            <FiCheck /> Crear perfil
          </button>
        </>
      }
    >
      <div className="form-actividad">
        <label>
          <span>Nombre</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Técnico con moto" />
        </label>
        <label>
          <span>Para qué es (opcional)</span>
          <input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
        </label>
        <label>
          <span>Empezar con los permisos de</span>
          <select value={copiarDe} onChange={(e) => setCopiarDe(e.target.value)}>
            <option value="">Ninguno (en blanco)</option>
            {perfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Modal>
  );
}
