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
  const {
    perfiles,
    personas,
    crearPerfil,
    editarPerfil,
    eliminarPerfil,
    cambiarPermiso,
    cambiarGrupo,
    asignar,
    gruposDe,
    gruposEmpresa,
    cambiarGruposACargo,
  } = usePermisos();
  const [agregando, setAgregando] = useState(false); // ventana "Agregar persona a este perfil"
  const [aCargo, setACargo] = useState(null); // persona a la que se le eligen los grupos a cargo
  // Cambio de perfil pendiente de confirmar: { persona, perfilId, alTerminar }
  const [cambio, setCambio] = useState(null);
  const pedirCambio = (persona, perfilId, alTerminar) => {
    if ((persona.perfilId ?? null) === (perfilId ?? null)) return;
    setCambio({ persona, perfilId, alTerminar });
  };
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
            <div className="aviso error">
              <strong>
                {sinPerfil.length} {sinPerfil.length === 1 ? 'persona sin perfil' : 'personas sin perfil'}
              </strong>{' '}
              (no pueden entrar a la app ni a la web): {sinPerfil.map((x) => `${x.nombres} ${x.apellidos}`).join(', ')}.
              Elige un perfil y agrégalas.
            </div>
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
            <div className="cab-panel">
              <h2>
                <FiUsers /> Personas con este perfil ({suyas.length})
              </h2>
              <button className="btn peq primario" onClick={() => setAgregando(true)}>
                <FiPlus /> Agregar persona a este perfil
              </button>
            </div>
            <ul className="personas-perfil">
              {suyas.map((x) => (
                <li key={x.id}>
                  <Avatar nombres={x.nombres} apellidos={x.apellidos} foto={x.foto} tam={28} />
                  <span>
                    {x.nombres} {x.apellidos}
                    <small className="bloque">{x.cargo}</small>
                    {/* Si el perfil entra a la web: zonas a cargo (si tiene, solo ve a los trabajadores de esas zonas) */}
                    {x.usaWeb && (
                      <button className="enlace grupos-cargo" onClick={() => setACargo(x)}>
                        <FiUsers />{' '}
                        {gruposDe(x.id).length
                          ? `A cargo: ${gruposDe(x.id).join(', ')}`
                          : 'Ve a todos los trabajadores (tocar para limitar)'}
                      </button>
                    )}
                  </span>
                  <select
                    value={x.perfilId ?? ''}
                    onChange={(e) => pedirCambio(x, e.target.value || null)}
                    title="Cambiar perfil"
                  >
                    <option value="">Sin perfil (sin acceso)</option>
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
            <small className="nota">
              Las personas se crean en Trabajadores. Cada una tiene un solo perfil: al agregarla a este, deja el que
              tenía.
            </small>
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
      {agregando && (
        <AgregarPersonaModal
          perfil={perfil}
          perfiles={perfiles}
          otras={otras}
          onCerrar={() => setAgregando(false)}
          onAgregar={(x, hecho) => pedirCambio(x, perfil.id, hecho)}
        />
      )}
      {cambio && (
        <ConfirmarCambioPerfil
          cambio={cambio}
          perfiles={perfiles}
          zonas={gruposDe(cambio.persona.id)}
          onCerrar={() => setCambio(null)}
          onConfirmar={() => {
            asignar(cambio.persona.id, cambio.perfilId);
            cambio.alTerminar?.();
            setCambio(null);
          }}
        />
      )}
      {aCargo && (
        <GruposACargoModal
          persona={aCargo}
          grupos={gruposEmpresa}
          actuales={gruposDe(aCargo.id)}
          onCerrar={() => setACargo(null)}
          onGuardar={(lista) => {
            cambiarGruposACargo(aCargo.id, lista);
            setACargo(null);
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

// Grupos que supervisa una persona de la web. Sin grupos → ve a todos los trabajadores de la empresa.
function GruposACargoModal({ persona, grupos, actuales, onCerrar, onGuardar }) {
  const [elegidos, setElegidos] = useState(actuales);
  const cambiar = (g) => setElegidos((l) => (l.includes(g) ? l.filter((x) => x !== g) : [...l, g]));
  return (
    <Modal
      titulo={`Grupos a cargo de ${persona.nombres} ${persona.apellidos}`}
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn primario" onClick={() => onGuardar(elegidos)}>
            Guardar
          </button>
        </>
      }
    >
      <p className="nota">
        Si eliges grupos, esta persona solo verá a los trabajadores de esos grupos (mapa, historial, reportes y demás).
        Si no eliges ninguno, verá a todos los trabajadores de la empresa. El cambio queda en la bitácora.
      </p>
      <div className="lista-check">
        {grupos.map((g) => (
          <label key={g} className="check">
            <input type="checkbox" checked={elegidos.includes(g)} onChange={() => cambiar(g)} /> {g}
          </label>
        ))}
        {grupos.length === 0 && <p className="nota">La empresa todavía no tiene grupos.</p>}
      </div>
      <div className={`aviso ${elegidos.length ? 'info' : 'advertencia'}`}>
        {elegidos.length
          ? `Verá solo a los trabajadores de: ${[...elegidos].sort().join(', ')}.`
          : 'Sin grupos: verá a todos los trabajadores.'}
      </div>
    </Modal>
  );
}

// Agregar personas (creadas en Trabajadores) a este perfil. Primero las que no tienen perfil.
function AgregarPersonaModal({ perfil, perfiles, otras, onCerrar, onAgregar }) {
  const [buscar, setBuscar] = useState('');
  const [agregadas, setAgregadas] = useState([]);
  const lista = otras
    .filter((x) =>
      `${x.nombres} ${x.apellidos} ${x.cedula ?? ''} ${x.cargo ?? ''}`.toLowerCase().includes(buscar.toLowerCase()),
    )
    .sort((a, b) => (a.perfilId ? 1 : 0) - (b.perfilId ? 1 : 0) || a.nombres.localeCompare(b.nombres));
  return (
    <Modal
      titulo={`Agregar personas al perfil ${perfil.nombre}`}
      onCerrar={onCerrar}
      pie={
        <button className="btn primario" onClick={onCerrar}>
          Listo
        </button>
      }
    >
      <input
        className="buscar"
        placeholder="Buscar por nombre, cédula o cargo…"
        value={buscar}
        onChange={(e) => setBuscar(e.target.value)}
      />
      <ul className="lista-agregar">
        {lista.map((x) => {
          const actual = perfiles.find((p) => p.id === x.perfilId)?.nombre;
          return (
            <li key={x.id}>
              <Avatar nombres={x.nombres} apellidos={x.apellidos} foto={x.foto} tam={30} />
              <span>
                <strong>
                  {x.nombres} {x.apellidos}
                </strong>
                <small className="bloque">
                  {x.cargo}
                  {x.cedula ? ` · C.C. ${x.cedula}` : ''}
                </small>
              </span>
              {actual ? (
                <span className="chip muted">Hoy: {actual}</span>
              ) : (
                <span className="chip danger">Sin perfil</span>
              )}
              <button
                className="btn peq"
                onClick={() => onAgregar(x, () => setAgregadas((l) => [...l, `${x.nombres} ${x.apellidos}`]))}
              >
                <FiPlus /> Agregar
              </button>
            </li>
          );
        })}
        {lista.length === 0 && (
          <li className="nota">
            No hay más personas. Para una persona nueva, créala primero en la pestaña Trabajadores.
          </li>
        )}
      </ul>
      {agregadas.length > 0 && <div className="aviso info">Agregadas: {agregadas.join(', ')}.</div>}
      <small className="nota">Si la persona ya tenía otro perfil, al agregarla aquí deja el anterior.</small>
    </Modal>
  );
}

// Aviso antes de cambiar el perfil de una persona: qué gana, qué pierde y qué queda en la bitácora
function ConfirmarCambioPerfil({ cambio, perfiles, zonas, onCerrar, onConfirmar }) {
  const { persona, perfilId } = cambio;
  const antes = perfiles.find((p) => p.id === persona.perfilId);
  const despues = perfiles.find((p) => p.id === perfilId);
  const app = (p) => !!p?.permisos.some((c) => PERMISOS_APP[c]);
  const web = (p) => !!p?.permisos.some((c) => PERMISOS_WEB[c]);
  const usa = (p) =>
    !p
      ? 'nada (sin acceso)'
      : app(p) && web(p)
        ? 'la app y la web'
        : app(p)
          ? 'la app'
          : web(p)
            ? 'la web'
            : 'nada (el perfil no tiene permisos)';
  const nombre = `${persona.nombres} ${persona.apellidos}`;
  const efectos = [];
  if (!despues) efectos.push(['error', 'Quedará sin perfil: no podrá entrar a la app ni a la web.']);
  if (app(antes) && !app(despues))
    efectos.push(['advertencia', 'Dejará de usar la app: el GPS ya no lo seguirá y no saldrá en el mapa.']);
  if (!app(antes) && app(despues))
    efectos.push(['info', 'Usará la app: el GPS lo seguirá dentro de su horario (debe activar su celular).']);
  if (web(antes) && !web(despues)) {
    efectos.push(['advertencia', 'Ya no podrá entrar a la web.']);
    if (zonas.length) efectos.push(['advertencia', `Perderá sus zonas a cargo: ${zonas.join(', ')}.`]);
  }
  if (!web(antes) && web(despues)) {
    efectos.push(['info', 'Podrá entrar a la web con su correo y ver la información que permite el perfil.']);
    if (!persona.correo)
      efectos.push([
        'advertencia',
        'No tiene correo registrado: agrégalo en Trabajadores para que pueda entrar a la web.',
      ]);
  }
  if (despues)
    efectos.push([
      'info',
      `Tendrá los ${despues.permisos.length} permisos del perfil ${despues.nombre}${antes ? ` y dejará los de ${antes.nombre}` : ''}.`,
    ]);
  return (
    <Modal
      titulo="Cambiar perfil"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button className={`btn ${despues ? 'primario' : 'peligro'}`} onClick={onConfirmar}>
            {despues ? 'Sí, cambiar perfil' : 'Sí, quitar perfil'}
          </button>
        </>
      }
    >
      <p>
        Vas a cambiar el perfil de <strong>{nombre}</strong>:
      </p>
      <div className="cambio-perfil">
        <span className="chip muted">{antes?.nombre ?? 'Sin perfil'}</span>
        <span>→</span>
        <span className={`chip ${despues ? 'info' : 'danger'}`}>{despues?.nombre ?? 'Sin perfil'}</span>
      </div>
      <p className="nota">
        Hoy usa <strong>{usa(antes)}</strong>. Después usará <strong>{usa(despues)}</strong>.
      </p>
      <ul className="efectos-cambio">
        {efectos.map(([tipo, texto]) => (
          <li key={texto} className={`aviso ${tipo}`}>
            {texto}
          </li>
        ))}
      </ul>
      <small className="nota">El cambio queda en la bitácora: quién lo hizo, a quién y cuándo.</small>
    </Modal>
  );
}
