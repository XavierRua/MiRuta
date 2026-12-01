import { FiAlertTriangle, FiClock, FiDollarSign, FiInbox } from 'react-icons/fi';
import { pesos } from '../../config/planes';
import {
  estadoEmpresa,
  fechaLarga,
  grupoEmpresa,
  resultadosMensuales,
  usoEmpresa,
  usePlataforma,
} from '../../context/PlataformaContext';
import { aTextoFecha } from '../../utils/fechas';

// Resumen del negocio: en 10 segundos, cómo va MiRuta (solo el administrador de la aplicación)
export default function ResumenPanel({ onAbrir, onIrA }) {
  const { empresas, pagos, gastos, solicitudes, planDe } = usePlataforma();
  const hoy = aTextoFecha(new Date());
  const mes = hoy.slice(0, 7);
  const activas = empresas.filter((e) => grupoEmpresa(e) === 'activas');
  // Ingreso mensual recurrente: lo que pagan al mes las empresas que ya pagan (el anual cuenta como anual / 12)
  const pagan = activas.filter((e) => e.pagadoHasta);
  const recurrente = pagan.reduce(
    (t, e) => t + (e.ciclo === 'anual' ? Math.round((e.precio?.anual ?? 0) / 12) : (e.precio?.mensual ?? 0)),
    0,
  );
  const ingresosMes = pagos.filter((p) => p.fecha.slice(0, 7) === mes).reduce((t, p) => t + p.valor, 0);
  const nuevos = empresas.filter((e) => e.creadaEn?.slice(0, 7) === mes).length;
  const cancelaciones = empresas.filter(
    (e) => e.situacion === 'historico' && e.historico?.fecha?.slice(0, 7) === mes,
  ).length;
  const pruebas = activas
    .map((e) => ({ e, est: estadoEmpresa(e) }))
    .filter(({ est }) => est.clave === 'prueba' && est.restantes <= 7)
    .sort((a, b) => a.est.restantes - b.est.restantes);
  const porCobrar = activas
    .map((e) => ({ e, est: estadoEmpresa(e) }))
    .filter(({ est }) => est.clave === 'por_vencer' || est.clave === 'gracia');
  const enRiesgo = activas.map((e) => ({ e, uso: usoEmpresa(e) })).filter(({ uso }) => uso.riesgo);
  const pendientes = solicitudes.filter((s) => s.estado === 'pendiente').length;
  const enRevision = empresas.filter((e) => grupoEmpresa(e) === 'revision').length;
  const meses = resultadosMensuales(pagos, gastos, 6);
  const tope = Math.max(1, ...meses.map((m) => m.ingresos));
  const nombre = (e) => e.acronimo || e.nombre;

  const kpis = [
    ['Ingresos del mes', pesos(ingresosMes), 'pagos registrados'],
    ['Ingreso mensual recurrente', pesos(recurrente), `${pagan.length} empresas que pagan`],
    ['Clientes activos', activas.length, `${activas.filter((e) => !e.pagadoHasta).length} en prueba gratis`],
    ['Nuevos este mes', nuevos, `${cancelaciones} pasaron a histórico`],
  ];

  return (
    <>
      <div className="kpis">
        {kpis.map(([t, v, sub]) => (
          <div key={t} className="kpi">
            <span>{t}</span>
            <strong>{v}</strong>
            <small className="texto-suave">{sub}</small>
          </div>
        ))}
      </div>

      <div className="resumen-grid">
        <section className="panel">
          <h2>
            <FiAlertTriangle /> Clientes en riesgo ({enRiesgo.length})
          </h2>
          {enRiesgo.length ? (
            <ul className="lista-resumen">
              {enRiesgo.map(({ e, uso }) => (
                <li key={e.id}>
                  <button className="enlace" onClick={() => onAbrir(e.id, 'uso')}>
                    {nombre(e)}
                  </button>{' '}
                  <span className={`chip ${uso.nivel.clase}`}>{uso.nivel.texto}</span>
                  <small className="bloque">{uso.motivos.join(' · ')}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="nota">Todas las empresas activas están usando MiRuta.</p>
          )}
          <small className="nota">
            Una empresa que paga pero no usa MiRuta es la que va a cancelar: llámala antes.
          </small>
        </section>

        <section className="panel">
          <h2>
            <FiClock /> Pruebas que terminan esta semana ({pruebas.length})
          </h2>
          {pruebas.length ? (
            <ul className="lista-resumen">
              {pruebas.map(({ e, est }) => (
                <li key={e.id}>
                  <button className="enlace" onClick={() => onAbrir(e.id, 'plan')}>
                    {nombre(e)}
                  </button>{' '}
                  termina el {fechaLarga(est.hasta)}{' '}
                  <small>
                    ({est.restantes === 0 ? 'hoy' : `en ${est.restantes} ${est.restantes === 1 ? 'día' : 'días'}`}) ·{' '}
                    {planDe(e)?.nombre}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="nota">Ninguna prueba termina en los próximos 7 días.</p>
          )}
        </section>

        <section className="panel">
          <h2>
            <FiDollarSign /> Por cobrar ({porCobrar.length})
          </h2>
          {porCobrar.length ? (
            <ul className="lista-resumen">
              {porCobrar.map(({ e, est }) => (
                <li key={e.id}>
                  <button className="enlace" onClick={() => onAbrir(e.id, 'plan')}>
                    {nombre(e)}
                  </button>{' '}
                  <span className={`chip ${est.clase}`}>{est.texto}</span>{' '}
                  {pesos(e.ciclo === 'anual' ? e.precio?.anual : e.precio?.mensual)}
                  <small className="bloque">
                    {est.clave === 'gracia' ? 'se suspende' : 'vence'} el {fechaLarga(est.hasta)}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="nota">Nada por cobrar en los próximos 7 días.</p>
          )}
        </section>

        <section className="panel">
          <h2>
            <FiInbox /> Pendientes
          </h2>
          <ul className="lista-resumen">
            <li>
              <button className="enlace" onClick={() => onIrA('solicitudes')}>
                Solicitudes de cambio de administrador
              </button>
              : <strong>{pendientes}</strong>
            </li>
            <li>
              <button className="enlace" onClick={() => onIrA('empresas', 'revision')}>
                Cuentas en revisión
              </button>
              : <strong>{enRevision}</strong>
            </li>
          </ul>
          <h3 className="subtitulo">Ingresos de los últimos 6 meses</h3>
          <div className="barras-resultado mini">
            {meses.map((m) => (
              <div key={m.clave} className="mes-barras">
                <div className="barras">
                  <span
                    className="barra-mes ingreso"
                    style={{ height: `${(m.ingresos / tope) * 100}%` }}
                    title={pesos(m.ingresos)}
                  />
                </div>
                <small>{m.texto}</small>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
