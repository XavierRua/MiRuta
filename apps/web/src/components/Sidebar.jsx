import { useState } from 'react';
import { FiChevronDown, FiChevronRight, FiLogOut } from 'react-icons/fi';
import { useSesion } from '../context/SesionContext';
import { GRUPOS_MENU, menu } from '../navigation/menu';
import { api } from '../services/api';
import { useConfig } from '../context/ConfigContext';
import { usePermisos } from '../context/PermisosContext';
import { usePlataforma } from '../context/PlataformaContext';
import { useBitacora } from '../context/BitacoraContext';

// Quién recibe cada alerta: los perfiles con su permiso (el administrador las ve todas)
export const PERMISO_ALERTA = {
  llegada_tarde: 'web.alertas.llegadaTarde',
  bateria_baja: 'web.alertas.bateriaBaja',
  sin_conexion: 'web.alertas.sinConexion',
};

export default function Sidebar() {
  const { usuario, salir, empresaId, setEmpresaId, pantalla, irA, cambiarPerfilDemo } = useSesion();
  const { indicadores, logos } = useConfig();
  const { puede, perfiles, personas, esPlataforma, esAdministrador } = usePermisos();
  // Demo: personas de la web para "Ver como" (así se prueba lo que ve cada una, con sus zonas a cargo)
  const personasWeb = personas.filter((x) => x.usaWeb);
  const { empresas } = usePlataforma();
  const { registrar } = useBitacora();
  const empresa = empresas.find((e) => e.id === empresaId);
  // Cada opción del menú puede pedir uno o varios permisos (basta con tener uno); "Empresas" solo para la plataforma
  const visibles = menu.filter(
    (m) =>
      (!m.soloPlataforma || esPlataforma) &&
      (!m.soloAdministrador || esAdministrador) &&
      (!m.permisos || m.permisos.some(puede)),
  );
  // Grupos plegados (se recuerdan en este navegador). El grupo de la pantalla abierta siempre se muestra.
  const [plegados, setPlegados] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('miruta.menuPlegado') ?? '[]');
    } catch {
      return [];
    }
  });
  const plegar = (grupo) => {
    const nuevos = plegados.includes(grupo) ? plegados.filter((g) => g !== grupo) : [...plegados, grupo];
    setPlegados(nuevos);
    try {
      localStorage.setItem('miruta.menuPlegado', JSON.stringify(nuevos));
    } catch {
      // queda en memoria
    }
  };
  const deMiRuta = visibles.filter((m) => m.soloPlataforma);
  const deEmpresa = visibles.filter((m) => !m.soloPlataforma);
  const abiertas = api
    .getAlertas(indicadores.limiteVelocidad)
    .filter((a) => a.estado === 'abierta' && (!PERMISO_ALERTA[a.tipo] || puede(PERMISO_ALERTA[a.tipo]))).length;

  // El administrador de la aplicación cambia de empresa: queda en la bitácora de esa empresa
  const cambiarEmpresa = (id) => {
    setEmpresaId(id);
    registrar({
      accion: 'Entró a la empresa',
      detalle: `${empresas.find((e) => e.id === id)?.nombre} (administrador de la aplicación)`,
      empresa: id,
    });
  };

  const valorDemo =
    usuario.tipo === 'perfil'
      ? usuario.personaId
        ? `persona:${usuario.personaId}`
        : `perfil:${usuario.perfilId}`
      : usuario.tipo;

  return (
    <aside className="sidebar">
      <div className="logo">
        <span className="logo-icono">◉</span> MiRuta
      </div>

      {/* Lo del administrador de la aplicación: bloque aparte, arriba y en morado (no es de ninguna empresa) */}
      {deMiRuta.length > 0 && (
        <div className="bloque-plataforma">
          <span className="titulo-bloque">
            Administración MiRuta <em className="solo-tu">Solo tú</em>
          </span>
          {deMiRuta.map(({ id, texto, Icono }) => (
            <button
              key={id}
              className={`opcion-plataforma ${pantalla === id ? 'activo' : ''}`}
              onClick={() => irA(id)}
              title="Solo la ve el administrador de la aplicación"
            >
              <Icono />
              <span>{texto}</span>
            </button>
          ))}
        </div>
      )}

      <label className="empresa-selector">
        <span>Empresa</span>
        {esPlataforma ? (
          <div className="select-wrap">
            <select value={empresaId} onChange={(e) => cambiarEmpresa(e.target.value)}>
              {/* Las empresas en histórico no aparecen (salvo la que está abierta) */}
              {empresas
                .filter((e) => e.situacion !== 'historico' || e.id === empresaId)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.acronimo || e.nombre}
                  </option>
                ))}
            </select>
            <FiChevronDown />
          </div>
        ) : (
          <strong className="empresa-fija">{empresa?.nombre}</strong>
        )}
      </label>

      {/* Logo de la empresa seleccionada (el mismo que ve el trabajador en la app) */}
      {logos[empresaId] && (
        <div className="logo-empresa-sidebar">
          <img src={logos[empresaId]} alt="Logo de la empresa" />
        </div>
      )}

      <nav>
        {GRUPOS_MENU.map(([grupo, titulo]) => {
          const opciones = deEmpresa.filter((m) => m.grupo === grupo);
          if (!opciones.length) return null;
          const cerrado = plegados.includes(grupo) && !opciones.some((m) => m.id === pantalla);
          return (
            <div key={grupo} className="grupo-menu">
              <button className="titulo-grupo" onClick={() => plegar(grupo)} title={cerrado ? 'Mostrar' : 'Esconder'}>
                <span>{titulo}</span>
                {cerrado ? <FiChevronRight /> : <FiChevronDown />}
              </button>
              {!cerrado &&
                opciones.map(({ id, texto, Icono }) => (
                  <button key={id} className={pantalla === id ? 'activo' : ''} onClick={() => irA(id)}>
                    <Icono />
                    <span>{texto}</span>
                    {id === 'alertas' && abiertas > 0 && <em className="contador">{abiertas}</em>}
                  </button>
                ))}
            </div>
          );
        })}
      </nav>

      {/* Demo: probar el panel con los permisos de otro perfil */}
      <label className="empresa-selector perfil-demo">
        <span>Ver como (demo)</span>
        <div className="select-wrap">
          <select
            value={valorDemo}
            onChange={(e) => {
              const v = e.target.value;
              if (v.startsWith('persona:')) {
                const x = personasWeb.find((y) => y.id === v.slice(8));
                cambiarPerfilDemo(
                  'perfil',
                  perfiles.find((p) => p.id === x?.perfilId),
                  x?.id,
                );
              } else if (v.startsWith('perfil:'))
                cambiarPerfilDemo(
                  'perfil',
                  perfiles.find((p) => p.id === v.slice(7)),
                );
              else cambiarPerfilDemo(v);
              irA('mapa');
            }}
          >
            <option value="plataforma">Administrador de la aplicación</option>
            <option value="admin">Administrador de la empresa</option>
            {perfiles.map((p) => (
              <option key={p.id} value={`perfil:${p.id}`}>
                Perfil: {p.nombre}
              </option>
            ))}
            {personasWeb.length > 0 && (
              <optgroup label="Personas de la web">
                {personasWeb.map((x) => (
                  <option key={x.id} value={`persona:${x.id}`}>
                    {x.nombres} {x.apellidos} ({perfiles.find((p) => p.id === x.perfilId)?.nombre})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <FiChevronDown />
        </div>
      </label>

      <div className="usuario">
        <div className="avatar">{usuario.iniciales}</div>
        <div>
          <strong>{usuario.nombre}</strong>
          <small>{usuario.rol}</small>
        </div>
        <button className="icono" title="Salir" onClick={salir}>
          <FiLogOut />
        </button>
      </div>
    </aside>
  );
}
