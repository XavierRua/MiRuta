import { usoEmpresa } from '../../context/PlataformaContext';

// Pestaña "Uso" de la ficha: qué tanto usa la empresa MiRuta (para detectar a tiempo un cliente en riesgo)
export default function UsoEmpresa({ empresa: e }) {
  const u = usoEmpresa(e);
  const sinDatos = !e.uso;
  return (
    <div className="uso-empresa">
      <div className="kpis">
        <div className="kpi">
          <span>Nivel de uso</span>
          <strong>
            <span className={`chip ${u.nivel.clase}`}>{u.nivel.texto}</span>
          </strong>
        </div>
        <div className="kpi">
          <span>Trabajadores que usaron la app (7 días)</span>
          <strong>
            {u.usaronApp7d} de {u.conCelular}
          </strong>
          <small className="texto-suave">{u.pctApp} % de los que tienen la app activada</small>
        </div>
        <div className="kpi">
          <span>Reportes enviados (7 días)</span>
          <strong>{u.pctReportes == null ? '—' : `${u.pctReportes} %`}</strong>
          <small className="texto-suave">
            {e.uso?.reportes7d ?? 0} de {e.uso?.esperados7d ?? 0} esperados
          </small>
        </div>
        <div className="kpi">
          <span>Último ingreso del administrador a la web</span>
          <strong>{u.diasAdmin == null ? 'Nunca' : u.diasAdmin === 0 ? 'Hoy' : `Hace ${u.diasAdmin} días`}</strong>
          <small className="texto-suave">{e.administrador?.nombre}</small>
        </div>
      </div>
      {u.riesgo ? (
        <div className="aviso advertencia">
          <strong>Cliente en riesgo:</strong> {u.motivos.join('; ')}. Conviene llamar a {e.administrador?.nombre} (
          {e.administrador?.telefono}) para ayudarle a usar MiRuta.
        </div>
      ) : (
        <div className="aviso info">La empresa está usando MiRuta con normalidad.</div>
      )}
      {sinDatos && <small className="nota">Empresa nueva: todavía no hay datos de uso.</small>}
      <small className="nota">
        Se considera en riesgo si ningún trabajador ha activado la app, si menos de la mitad la usaron en los últimos 7
        días, si envían menos del 60 % de los reportes o si el administrador no entra a la web hace más de 14 días.
      </small>
    </div>
  );
}
