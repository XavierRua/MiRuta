import { FiArchive, FiLock } from 'react-icons/fi';

// Lo que ve una persona de la empresa que no tiene acceso: cuenta en histórico, suspendida (perfiles distintos
// al administrador) o con el plazo de consulta vencido.
export default function SinAccesoPantalla({ acceso, empresa }) {
  const historico = acceso.motivo === 'historico';
  const fecha = (t) =>
    new Date(`${t}T00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <div className="sin-acceso">
      <div className="sin-acceso-icono">{historico ? <FiArchive /> : <FiLock />}</div>
      <h2>{historico ? 'Sin servicio con MiRuta' : 'Cuenta suspendida'}</h2>
      <p>
        {historico
          ? `${empresa?.acronimo || empresa?.nombre} ya no tiene servicio activo con MiRuta.`
          : acceso.motivo === 'vencido'
            ? `Terminó el plazo para consultar y descargar la información (${fecha(acceso.hasta)}).`
            : `La cuenta de ${empresa?.acronimo || empresa?.nombre} está suspendida. Mientras tanto, solo el administrador de la empresa puede entrar a consultar y descargar informes.`}
      </p>
      <p>
        Si tienes dudas, comunícate con{' '}
        {historico || acceso.motivo === 'vencido' ? 'MiRuta' : 'el administrador de tu empresa'}.
      </p>
    </div>
  );
}
