import { createContext, useContext, useState } from 'react';
import { usePlataforma } from './PlataformaContext';

const SesionContext = createContext(null);

// Quién inició sesión, la empresa en la que está y la pantalla actual.
// usuario.tipo: 'plataforma' (administrador de la aplicación: elige la empresa), 'admin' (administrador de la
// empresa) o 'perfil' (una persona con un perfil de la empresa: perfilId).
export function SesionProvider({ children }) {
  const { empresas } = usePlataforma();
  const [usuario, setUsuario] = useState(null);
  const [empresaId, setEmpresaId] = useState(empresas[0]?.id);
  const [pantalla, irA] = useState('mapa');

  const entrar = () =>
    setUsuario({ nombre: 'Xavier Rúa', iniciales: 'XR', rol: 'Administrador de la aplicación', tipo: 'plataforma' });
  // Demo: ver el panel como otro perfil para probar los permisos (con Supabase el perfil viene del usuario)
  const cambiarPerfilDemo = (tipo, perfil) =>
    setUsuario((u) => ({
      ...u,
      tipo,
      perfilId: perfil?.id ?? null,
      rol:
        tipo === 'plataforma'
          ? 'Administrador de la aplicación'
          : tipo === 'admin'
            ? 'Administrador de la empresa'
            : perfil?.nombre,
    }));
  const salir = () => {
    setUsuario(null);
    irA('mapa');
  };

  return (
    <SesionContext.Provider
      value={{ usuario, entrar, salir, cambiarPerfilDemo, empresaId, setEmpresaId, pantalla, irA }}
    >
      {children}
    </SesionContext.Provider>
  );
}

export function useSesion() {
  return useContext(SesionContext);
}
