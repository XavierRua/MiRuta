import { createContext, useContext, useState } from 'react';
import { INDICADORES_DEFECTO } from '../config/indicadores';
import { useSesion } from './SesionContext';
import { usePlataforma } from './PlataformaContext';

const ConfigContext = createContext(null);
const CLAVE = 'miruta.indicadores.porEmpresa';

// Cada empresa tiene sus propios indicadores (empresaId → valores). En la demo se guardan en el navegador;
// con Supabase, en la tabla configuracion_empresa. Una empresa nueva arranca con los de su configuración inicial.
function leer() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}');
  } catch {
    return {};
  }
}

export function ConfigProvider({ children }) {
  const { empresaId } = useSesion();
  const { empresas } = usePlataforma();
  const [porEmpresa, setPorEmpresa] = useState(leer);
  const inicial = empresas.find((e) => e.id === empresaId)?.configInicial?.indicadores;
  const indicadores = { ...INDICADORES_DEFECTO, ...(inicial ?? {}), ...(porEmpresa[empresaId] ?? {}) };
  // Logo de cada empresa (empresaId → imagen). Con Supabase: empresas.logo_url (bucket "logos", 0015)
  const [logos, setLogos] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('miruta.logos') ?? '{}');
    } catch {
      return {};
    }
  });
  const guardarLogo = (empresaId, imagen) => {
    const nuevos = { ...logos };
    if (imagen) nuevos[empresaId] = imagen;
    else delete nuevos[empresaId];
    setLogos(nuevos);
    try {
      localStorage.setItem('miruta.logos', JSON.stringify(nuevos));
    } catch {
      // imagen muy pesada para el navegador: queda solo mientras la página esté abierta
    }
  };

  const guardarIndicadores = (nuevos) => {
    const todos = { ...porEmpresa, [empresaId]: nuevos };
    setPorEmpresa(todos);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(todos));
    } catch {
      // sin almacenamiento: queda solo mientras la página esté abierta
    }
  };

  return (
    <ConfigContext.Provider value={{ indicadores, guardarIndicadores, logos, guardarLogo }}>
      {children}
    </ConfigContext.Provider>
  );
}

export function useConfig() {
  return useContext(ConfigContext);
}
