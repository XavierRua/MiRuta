import { useMemo } from 'react';
import { useSesion } from '../context/SesionContext';
import { api } from '../services/api';
import { usePermisos } from '../context/PermisosContext';

// Trabajadores y vehículos de la empresa seleccionada en el menú lateral.
// Si la persona tiene grupos a cargo, solo recibe a los trabajadores de esos grupos (en todas las pantallas).
// Los empleados nuevos (creados en Trabajadores) aparecen aquí cuando tengan perfil de app y activen su celular.
export function useEmpresa() {
  const { empresaId } = useSesion();
  const { misGrupos, personas, vehiculosEmpresa } = usePermisos() ?? {};
  // Solo los empleados cuyo perfil usa la app (los que el GPS sigue). Sin perfil o solo web → no salen aquí.
  const conApp = personas?.filter((p) => p.usaApp).map((p) => p.id);
  const clave = `${misGrupos?.join('|') ?? ''}#${conApp?.join('|') ?? ''}`;
  const trabajadores = useMemo(
    () =>
      api
        .getTrabajadores(empresaId)
        .filter((t) => !conApp || conApp.includes(t.id))
        .filter((t) => !misGrupos || misGrupos.includes(t.grupo)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [empresaId, clave],
  );
  // Incluye los vehículos propios registrados al crear un trabajador
  const vehiculos = vehiculosEmpresa ?? api.getVehiculos(empresaId);
  return { empresaId, trabajadores, vehiculos };
}
