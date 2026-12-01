import { useState } from 'react';
import DocumentosEmpresa from '../components/empresas/DocumentosEmpresa';
import PlanPagos from '../components/empresas/PlanPagos';
import { AdministradorEmpresa, DatosEmpresa } from '../components/empresas/FichaEmpresa';
import { usePlataforma } from '../context/PlataformaContext';
import { usePermisos } from '../context/PermisosContext';
import { useSesion } from '../context/SesionContext';

const PESTANAS = [
  ['datos', 'Datos'],
  ['documentos', 'Documentos'],
  ['administrador', 'Administrador'],
  ['plan', 'Plan y pagos'],
];

// "Mi empresa": lo que ve el administrador de la empresa de su propia cuenta en MiRuta.
// Consulta sus datos y su plan, sube y actualiza documentos (no los borra) y solicita el cambio de administrador.
// Los datos de la empresa solo los cambia el administrador de la aplicación.
export default function MiEmpresaScreen() {
  const { empresas } = usePlataforma();
  const { empresaId } = useSesion();
  const { esPlataforma } = usePermisos();
  const [pestana, setPestana] = useState('datos');
  const e = empresas.find((x) => x.id === empresaId);
  if (!e) return null;

  return (
    <div className="pagina">
      <div className="barra">
        <div className="segmentos">
          {PESTANAS.map(([id, texto]) => (
            <button key={id} className={pestana === id ? 'activo' : ''} onClick={() => setPestana(id)}>
              {texto}
            </button>
          ))}
        </div>
      </div>
      <section className="panel">
        {pestana === 'datos' && (
          <>
            <DatosEmpresa empresa={e} />
            <small className="nota">
              Para cambiar estos datos o el logo, comunícate con MiRuta. Los cambios quedan en la bitácora.
            </small>
          </>
        )}
        {pestana === 'documentos' && <DocumentosEmpresa empresa={e} esPlataforma={esPlataforma} />}
        {pestana === 'administrador' && <AdministradorEmpresa empresa={e} esPlataforma={esPlataforma} />}
        {pestana === 'plan' && <PlanPagos empresa={e} editable={false} />}
      </section>
    </div>
  );
}
