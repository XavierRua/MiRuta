import { createContext, useContext, useEffect, useState } from 'react';
import { PERMISOS_APP, PERMISOS_WEB, PLANTILLAS, textoPermiso } from '../config/permisos';
import { api } from '../services/api';
import { useSesion } from './SesionContext';
import { useBitacora } from './BitacoraContext';

const PermisosContext = createContext(null);
const CLAVE = 'miruta.perfiles';
// Demo: Jorge Pérez (Jefe de servicio técnico) tiene a cargo las zonas Norte y Sur
const GRUPOS_A_CARGO_INICIALES = { u2: ['Zona Norte', 'Zona Sur'] };

// Perfil de ejemplo creado por la empresa (no es plantilla): así se ve un perfil propio
const JEFE = {
  nombre: 'Jefe de servicio técnico',
  descripcion: 'Creado por la empresa: supervisa a los técnicos en campo',
  permisos: [
    'web.salud.verRespuestas',
    'web.preoperacional.ver',
    'web.pausas.ver',
    'web.incidentes.ver',
    'web.gps.apagar',
    'web.mensajes.enviar',
    'web.alertas.atender',
    'web.alertas.correoCriticas',
    'web.ausentismo.ver',
    'web.reportes.excluirHoras',
    'web.notificaciones.ver',
    'web.ingresos.ver',
    'web.actividades.autorizar',
    'web.alertas.llegadaTarde',
    'web.alertas.bateriaBaja',
    'web.alertas.sinConexion',
    'web.reportes.aceptarFueraPlazo',
  ],
};

// Perfiles con los que arranca una empresa: las plantillas SG-SST y Trabajador (copias que la empresa puede cambiar)
function perfilesIniciales(empresaId) {
  const lista = PLANTILLAS.map((p) => ({
    id: `${empresaId}-${p.id}`,
    nombre: p.nombre,
    descripcion: p.descripcion,
    permisos: [...p.permisos],
    plantilla: p.id,
  }));
  if (empresaId === 'e1') lista.push({ id: 'e1-jefe', ...JEFE, permisos: [...JEFE.permisos] });
  return lista;
}

function leer() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null') ?? { perfiles: {}, asignaciones: {} };
  } catch {
    return { perfiles: {}, asignaciones: {} };
  }
}

// Perfiles de cada empresa y el de cada persona. puede('web.pausas.configurar') → true / false.
// Administrador de la aplicación y administrador de la empresa: todo. Los demás: lo que tenga su perfil.
// En la demo se guarda en el navegador; con Supabase: perfiles_empresa, perfil_permisos y perfiles.perfil_id (0018),
// y el servidor vuelve a revisar cada permiso (tiene_permiso).
export function PermisosProvider({ children }) {
  const { usuario, empresaId } = useSesion();
  const { registrar } = useBitacora();
  const [datos, setDatos] = useState(leer);

  const guardar = (nuevo) => {
    setDatos(nuevo);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(nuevo));
    } catch {
      // queda en memoria
    }
  };

  // La primera vez que se abre una empresa, recibe sus perfiles iniciales
  useEffect(() => {
    if (empresaId && !datos.perfiles[empresaId]) {
      guardar({ ...datos, perfiles: { ...datos.perfiles, [empresaId]: perfilesIniciales(empresaId) } });
    }
  }, [empresaId]);

  const perfiles = datos.perfiles[empresaId] ?? perfilesIniciales(empresaId);

  // Todos los empleados de la empresa con su perfil. Se crean en "Trabajadores" y quedan SIN PERFIL hasta que se
  // les asigne uno en "Perfiles y permisos". El perfil decide qué usa cada uno (0025):
  //   usaApp: tiene permisos de la app → el GPS lo sigue y sale en el mapa
  //   usaWeb: tiene permisos de la web → entra a la web (y puede tener zonas a cargo)
  const usaAppPerfil = (perfilId) => !!perfiles.find((x) => x.id === perfilId)?.permisos.some((c) => PERMISOS_APP[c]);
  const usaWebPerfil = (perfilId) => !!perfiles.find((x) => x.id === perfilId)?.permisos.some((c) => PERMISOS_WEB[c]);
  const personas = [
    ...api.getTrabajadores(empresaId).map((t) => ({ ...t, inicial: 'trabajador' })),
    ...api.getUsuariosWeb(empresaId).map((u) => ({ ...u, inicial: u.perfilInicial })),
    // Empleados creados en "Trabajadores" (en la demo se guardan en el navegador)
    ...(datos.empleados?.[empresaId] ?? []).map((u) => ({ ...u, inicial: null })),
  ].map((p) => {
    const asignado = datos.asignaciones[p.id];
    const perfilId =
      asignado === null
        ? null
        : asignado && perfiles.some((x) => x.id === asignado)
          ? asignado
          : (perfiles.find((x) => x.id === `${empresaId}-${p.inicial}`)?.id ?? null);
    return { ...p, perfilId, usaApp: usaAppPerfil(perfilId), usaWeb: usaWebPerfil(perfilId) };
  });

  const esAdministrador = usuario?.tipo === 'plataforma' || usuario?.tipo === 'admin';

  // ---------- Grupos a cargo (0024): cada supervisor ve solo a su gente ----------
  // Persona de la web con grupos a cargo → solo ve a los trabajadores de esos grupos. Sin grupos → ve a todos.
  // Administradores: siempre a todos. Con Supabase el servidor aplica la misma regla (puede_ver_trabajador).
  const gruposACargo = { ...GRUPOS_A_CARGO_INICIALES, ...(datos.gruposACargo ?? {}) };
  const gruposDe = (personaId) => gruposACargo[personaId] ?? [];
  // Grupos que existen en la empresa (los de sus trabajadores)
  const gruposEmpresa = [
    ...new Set(
      api
        .getTrabajadores(empresaId)
        .map((t) => t.grupo)
        .filter(Boolean),
    ),
  ].sort();
  // En la demo, "Ver como" un perfil = la primera persona de la web que tiene ese perfil
  const miPersona =
    usuario?.tipo === 'perfil'
      ? (personas.find((p) => p.id === usuario.personaId) ??
        personas.find((p) => p.usaWeb && p.perfilId === usuario.perfilId))
      : null;
  const misGrupos =
    esAdministrador || !miPersona?.usaWeb || !gruposDe(miPersona.id).length ? null : gruposDe(miPersona.id);
  // Crear un empleado (pestaña Trabajadores). Queda sin perfil: no entra a la app ni a la web hasta que se le asigne
  // uno. Con Supabase: Edge Function "crear-empleado" (crea su usuario y su ficha en trabajadores; 0025).
  // Si trae su vehículo propio, también queda registrado en Vehículos (propietario: trabajador).
  const crearEmpleado = ({ vehiculoNuevo, ...datosPersona }) => {
    const id = `w${Date.now().toString(36)}`;
    const nuevo = { id, empresaId, ...datosPersona, creadoEn: new Date().toISOString() };
    guardar({
      ...datos,
      empleados: { ...(datos.empleados ?? {}), [empresaId]: [...(datos.empleados?.[empresaId] ?? []), nuevo] },
      ...(vehiculoNuevo
        ? {
            vehiculos: {
              ...(datos.vehiculos ?? {}),
              [empresaId]: [...(datos.vehiculos?.[empresaId] ?? []), { ...vehiculoNuevo, empresaId }],
            },
          }
        : {}),
    });
    registrar({
      accion: 'Creó un empleado',
      detalle: `${nuevo.nombres} ${nuevo.apellidos} · ${nuevo.cargo}`,
      despues: nuevo.vehiculoPlaca
        ? `Sin perfil · vehículo ${nuevo.vehiculoPlaca} (${vehiculoNuevo ? 'propio' : 'de la empresa'})`
        : 'Sin perfil · sin vehículo',
    });
    return nuevo;
  };
  // Vehículos de la empresa (ejemplo + los registrados aquí), con quién los usa
  const vehiculosEmpresa = [...api.getVehiculos(empresaId), ...(datos.vehiculos?.[empresaId] ?? [])].map((x) => {
    const nuevos = (datos.empleados?.[empresaId] ?? [])
      .filter((e) => e.vehiculoPlaca === x.placa)
      .map((e) => `${e.nombres} ${e.apellidos}`);
    const usan = [x.asignadoA, ...nuevos].filter(Boolean);
    return { ...x, asignadoA: usan.length ? usan.join(', ') : null };
  });
  const cambiarGruposACargo = (personaId, grupos) => {
    const persona = personas.find((x) => x.id === personaId);
    const antes = gruposDe(personaId);
    guardar({ ...datos, gruposACargo: { ...(datos.gruposACargo ?? {}), [personaId]: grupos } });
    registrar({
      accion: 'Cambió los grupos a cargo de una persona',
      detalle: `${persona?.nombres} ${persona?.apellidos}`,
      antes: antes.length ? antes.join(', ') : 'Ninguno (ve a todos)',
      despues: grupos.length ? grupos.join(', ') : 'Ninguno (ve a todos)',
    });
  };
  const esPlataforma = usuario?.tipo === 'plataforma';
  const miPerfil = perfiles.find((p) => p.id === usuario?.perfilId);
  const puede = (clave) => esAdministrador || !!miPerfil?.permisos.includes(clave);
  const tiene = (perfilId, clave) => !!perfiles.find((p) => p.id === perfilId)?.permisos.includes(clave);

  const cambiarPerfiles = (lista, bitacora) => {
    guardar({ ...datos, perfiles: { ...datos.perfiles, [empresaId]: lista } });
    if (bitacora) registrar(bitacora);
  };

  // ---------- Acciones del administrador de la empresa (o de quien tenga web.perfiles.gestionar) ----------
  const crearPerfil = ({ nombre, descripcion = '', copiarDe }) => {
    const base = perfiles.find((p) => p.id === copiarDe);
    const nuevo = {
      id: `${empresaId}-p${Date.now().toString(36)}`,
      nombre,
      descripcion,
      permisos: base ? [...base.permisos] : [],
    };
    cambiarPerfiles([...perfiles, nuevo], {
      accion: 'Creó un perfil',
      detalle: base ? `${nombre} (copia de ${base.nombre})` : nombre,
    });
    return nuevo;
  };
  const editarPerfil = (id, cambio) => {
    const antes = perfiles.find((p) => p.id === id);
    cambiarPerfiles(
      perfiles.map((p) => (p.id === id ? { ...p, ...cambio } : p)),
      cambio.nombre && cambio.nombre !== antes.nombre
        ? { accion: 'Renombró un perfil', detalle: 'Perfil', antes: antes.nombre, despues: cambio.nombre }
        : null,
    );
  };
  const eliminarPerfil = (id) => {
    const p = perfiles.find((x) => x.id === id);
    if (personas.some((x) => x.perfilId === id)) return false; // primero hay que pasar sus personas a otro perfil
    cambiarPerfiles(
      perfiles.filter((x) => x.id !== id),
      { accion: 'Eliminó un perfil', detalle: p.nombre },
    );
    return true;
  };
  const cambiarPermiso = (perfilId, clave, encendido) => {
    if (!esAdministrador && !puede('web.perfiles.gestionar')) return;
    const p = perfiles.find((x) => x.id === perfilId);
    if (!p) return;
    const lista = new Set(p.permisos);
    if (encendido) lista.add(clave);
    else lista.delete(clave);
    cambiarPerfiles(
      perfiles.map((x) => (x.id === perfilId ? { ...x, permisos: [...lista] } : x)),
      {
        accion: encendido ? 'Encendió un permiso' : 'Apagó un permiso',
        detalle: `${p.nombre} · ${textoPermiso(clave)}`,
        antes: encendido ? 'Apagado' : 'Encendido',
        despues: encendido ? 'Encendido' : 'Apagado',
      },
    );
  };
  const cambiarGrupo = (perfilId, claves, encendido) => {
    const p = perfiles.find((x) => x.id === perfilId);
    const lista = new Set(p.permisos);
    claves.forEach((c) => (encendido ? lista.add(c) : lista.delete(c)));
    cambiarPerfiles(
      perfiles.map((x) => (x.id === perfilId ? { ...x, permisos: [...lista] } : x)),
      {
        accion: encendido ? 'Encendió un grupo de permisos' : 'Apagó un grupo de permisos',
        detalle: `${p.nombre} · ${claves.length} permisos`,
      },
    );
  };
  // Cada persona tiene un solo perfil: asignarle uno nuevo reemplaza el anterior
  const asignar = (personaId, perfilId) => {
    const persona = personas.find((x) => x.id === personaId);
    const antes = perfiles.find((x) => x.id === persona?.perfilId)?.nombre ?? 'Sin perfil';
    const despues = perfiles.find((x) => x.id === perfilId)?.nombre ?? 'Sin perfil';
    // Si el nuevo perfil no entra a la web, pierde sus zonas a cargo (igual que en el servidor, 0025)
    const sinWeb = !usaWebPerfil(perfilId) && gruposDe(personaId).length;
    guardar({
      ...datos,
      asignaciones: { ...datos.asignaciones, [personaId]: perfilId },
      ...(sinWeb ? { gruposACargo: { ...gruposACargo, [personaId]: [] } } : {}),
    });
    registrar({
      accion: 'Cambió el perfil de una persona',
      detalle: `${persona?.nombres} ${persona?.apellidos}`,
      antes,
      despues,
    });
  };

  return (
    <PermisosContext.Provider
      value={{
        puede,
        tiene,
        esAdministrador,
        esPlataforma,
        miPerfil,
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
        miPersona,
        misGrupos,
        cambiarGruposACargo,
        crearEmpleado,
        vehiculosEmpresa,
        totalPermisos: Object.keys(PERMISOS_APP).length + Object.keys(PERMISOS_WEB).length,
      }}
    >
      {children}
    </PermisosContext.Provider>
  );
}

export function usePermisos() {
  return useContext(PermisosContext);
}

// <Permiso clave="web.pausas.configurar">…</Permiso>: muestra su contenido solo si el perfil tiene el permiso
export function Permiso({ clave, children }) {
  const { puede } = usePermisos();
  return puede(clave) ? children : null;
}
