import { useState } from 'react';
import { FiArrowUp, FiCheck, FiDollarSign, FiX } from 'react-icons/fi';
import Modal from '../Modal';
import { ACCIONES_CUENTA } from './EstadoCuentaModal';
import { DIAS_CONSULTA_DEFECTO, pesos } from '../../config/planes';
import {
  diferenciaAnual,
  estadoEmpresa,
  fechaLarga,
  sumarDias,
  sumarMeses,
  usePlataforma,
} from '../../context/PlataformaContext';
import { useSesion } from '../../context/SesionContext';
import { useBitacora } from '../../context/BitacoraContext';
import { api } from '../../services/api';
import { aTextoFecha } from '../../utils/fechas';

const CONCEPTOS = { mensual: 'Mensualidad', anual: 'Pago anual', diferencia: 'Diferencia por subir de plan' };

// Pestaña "Plan y pagos" de la ficha de una empresa. editable: solo el administrador de la aplicación.
export default function PlanPagos({ empresa: e, editable }) {
  const { pagos, planes, planDe, editarEmpresa } = usePlataforma();
  const { registrar } = useBitacora();
  const [cambiando, setCambiando] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [dias, setDias] = useState({
    diasPrueba: e.diasPrueba ?? 0,
    diasAdicionales: e.diasAdicionales ?? 0,
    diasConsulta: e.diasConsulta ?? DIAS_CONSULTA_DEFECTO,
  });
  const est = estadoEmpresa(e);
  const plan = planDe(e);
  const activos = api.getTrabajadores(e.id).filter((t) => t.celular).length;
  const propios = pagos.filter((p) => p.empresaId === e.id);
  const nombrePlan = (id) => planes.find((p) => p.id === id)?.nombre ?? '—';

  const guardarDias = () => {
    const cambio = {
      diasPrueba: Number(dias.diasPrueba) || 0,
      diasAdicionales: Number(dias.diasAdicionales) || 0,
      diasConsulta: Number(dias.diasConsulta) || 0,
    };
    editarEmpresa(e.id, cambio);
    registrar({
      accion: 'Cambió los días de prueba, adicionales o de consulta',
      detalle: e.nombre,
      antes: `Prueba ${e.diasPrueba} · adicionales ${e.diasAdicionales} · consulta ${e.diasConsulta ?? DIAS_CONSULTA_DEFECTO} días`,
      despues: `Prueba ${cambio.diasPrueba} · adicionales ${cambio.diasAdicionales} · consulta ${cambio.diasConsulta} días`,
      empresa: e.id,
    });
  };

  return (
    <div className="plan-pagos">
      <div className="kpis">
        <div className="kpi">
          <span>Estado</span>
          <strong>
            <span className={`chip ${est.clase}`}>{est.texto}</span>
          </strong>
          {est.hasta && <small>hasta el {fechaLarga(est.hasta)}</small>}
        </div>
        <div className="kpi">
          <span>Plan</span>
          <strong>{plan?.nombre ?? '—'}</strong>
          <small>
            {activos} de {e.planTrabajadores} trabajadores activos
          </small>
        </div>
        <div className="kpi">
          <span>Valor pactado ({e.ciclo === 'anual' ? 'anual' : 'mensual'})</span>
          <strong>{pesos(e.ciclo === 'anual' ? e.precio?.anual : e.precio?.mensual)}</strong>
          <small>se conserva hasta la renovación</small>
        </div>
        <div className="kpi">
          <span>Pagado hasta</span>
          <strong>{e.pagadoHasta ? fechaLarga(e.pagadoHasta) : 'En prueba'}</strong>
        </div>
      </div>

      {e.suspendidaManual && (
        <div className="aviso error">
          <strong>Suspendida a mano</strong>
          {e.suspension?.fecha &&
            ` el ${new Date(e.suspension.fecha).toLocaleDateString('es-CO')} por ${e.suspension.por}`}
          . Motivo: {e.suspension?.motivo ?? 'sin motivo registrado'}.
        </div>
      )}
      {e.situacion === 'revision' && (
        <div className="aviso advertencia">
          <strong>En revisión{e.revision?.conAcceso ? ' (con acceso)' : ' (sin acceso)'}</strong> desde el{' '}
          {new Date(e.revision?.fecha).toLocaleDateString('es-CO')}. {e.revision?.motivo}
        </div>
      )}
      {e.situacion === 'historico' && (
        <div className="aviso info">
          <strong>En histórico</strong> desde el {new Date(e.historico?.fecha).toLocaleDateString('es-CO')}. Motivo:{' '}
          {e.historico?.motivo}
        </div>
      )}
      {e.planPendiente && (
        <div className="aviso advertencia">
          Subió a <strong>{nombrePlan(e.planPendiente.planId)}</strong>: falta el pago de la diferencia,{' '}
          <strong>{pesos(e.planPendiente.valor)}</strong> ({e.planPendiente.meses} meses). El plan se activa al
          registrarlo.
        </div>
      )}
      {e.planProximo && (
        <div className="aviso info">
          En la siguiente renovación pasa a <strong>{nombrePlan(e.planProximo)}</strong>.
        </div>
      )}

      {editable && (
        <div className="botones">
          <button className="btn" onClick={() => setCambiando(true)}>
            <FiArrowUp /> Cambiar plan
          </button>
          <button className="btn primario" onClick={() => setPagando(true)}>
            <FiDollarSign /> Registrar pago
          </button>
        </div>
      )}

      <h3 className="subtitulo">Prueba gratis, días adicionales y días de consulta</h3>
      {editable ? (
        <div className="fila-dias">
          <label>
            Días de prueba gratis
            <input
              type="number"
              min={0}
              max={90}
              value={dias.diasPrueba}
              onChange={(x) => setDias({ ...dias, diasPrueba: x.target.value })}
            />
          </label>
          <label>
            Días adicionales después de vencer el pago
            <input
              type="number"
              min={0}
              max={60}
              value={dias.diasAdicionales}
              onChange={(x) => setDias({ ...dias, diasAdicionales: x.target.value })}
            />
          </label>
          <label>
            Días de consulta si se suspende
            <input
              type="number"
              min={0}
              max={180}
              value={dias.diasConsulta}
              onChange={(x) => setDias({ ...dias, diasConsulta: x.target.value })}
            />
          </label>
          <button
            className="btn"
            disabled={
              Number(dias.diasPrueba) === e.diasPrueba &&
              Number(dias.diasAdicionales) === e.diasAdicionales &&
              Number(dias.diasConsulta) === (e.diasConsulta ?? DIAS_CONSULTA_DEFECTO)
            }
            onClick={guardarDias}
          >
            <FiCheck /> Guardar
          </button>
        </div>
      ) : (
        <p>
          Prueba gratis: {e.diasPrueba} días (desde el {fechaLarga(e.creadaEn)}). Días adicionales después de vencer el
          pago: {e.diasAdicionales}. Si la cuenta se suspende, el administrador puede entrar a consultar y descargar{' '}
          {e.diasConsulta ?? DIAS_CONSULTA_DEFECTO} días.
        </p>
      )}
      <small className="nota">
        Avisos al cliente y a MiRuta: 3 días antes, el último día y al suspender (prueba y días adicionales), y 7 días
        antes de vencer el pago. Días de consulta: si la cuenta se suspende, solo el administrador de la empresa entra a
        consultar y descargar durante ese tiempo; los demás perfiles y los trabajadores quedan sin acceso desde el
        primer día. En histórico, nadie entra.
      </small>

      <h3 className="subtitulo">Pagos ({propios.length})</h3>
      {propios.length ? (
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Concepto</th>
              <th>Valor</th>
              <th>Pagado hasta</th>
              <th>Nota</th>
            </tr>
          </thead>
          <tbody>
            {propios.map((p) => (
              <tr key={p.id}>
                <td>{fechaLarga(p.fecha)}</td>
                <td>{CONCEPTOS[p.concepto]}</td>
                <td>{pesos(p.valor)}</td>
                <td>{fechaLarga(p.hasta)}</td>
                <td>
                  {p.nota}
                  <small className="bloque">{p.registradoPor}</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="nota">Todavía no hay pagos registrados.</p>
      )}

      {(e.suspensiones ?? []).length > 0 && (
        <>
          <h3 className="subtitulo">Cambios de estado de la cuenta ({e.suspensiones.length})</h3>
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Acción</th>
                <th>Motivo</th>
                <th>Quién</th>
              </tr>
            </thead>
            <tbody>
              {e.suspensiones.map((x, i) => (
                <tr key={i}>
                  <td>
                    {new Date(x.fecha).toLocaleString('es-CO', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </td>
                  <td>
                    {(() => {
                      const a = ACCIONES_CUENTA[{ suspendio: 'suspender', reactivo: 'reactivar' }[x.tipo] ?? x.tipo];
                      return (
                        <span className={`chip ${a?.clase ?? 'muted'}`}>
                          {a?.historial ?? x.tipo}
                          {x.tipo === 'revision' && !x.conAcceso ? ' · sin acceso' : ''}
                        </span>
                      );
                    })()}
                  </td>
                  <td>{x.motivo}</td>
                  <td>{x.por}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {cambiando && <CambiarPlanModal empresa={e} onCerrar={() => setCambiando(false)} />}
      {pagando && <PagoModal empresa={e} onCerrar={() => setPagando(false)} />}
    </div>
  );
}

function CambiarPlanModal({ empresa: e, onCerrar }) {
  const { planes, planDe, cambiarPlan } = usePlataforma();
  const { registrar } = useBitacora();
  const actual = planDe(e);
  const [planId, setPlanId] = useState(e.planId);
  const nuevo = planes.find((p) => p.id === planId);
  const sube = nuevo && nuevo.trabajadores > (actual?.trabajadores ?? 0);
  const activos = api.getTrabajadores(e.id).filter((t) => t.celular).length;

  let explicacion = '';
  if (nuevo && nuevo.id !== e.planId) {
    if (!sube) {
      explicacion = `Se aplica en la siguiente renovación${
        e.pagadoHasta ? ` (después del ${fechaLarga(e.pagadoHasta)})` : ''
      }.${activos > nuevo.trabajadores ? ` Ojo: hoy tiene ${activos} trabajadores activos; antes deberá desvincular celulares.` : ''}`;
    } else if (e.ciclo === 'anual' && e.pagadoHasta) {
      const d = diferenciaAnual(e, nuevo);
      explicacion = `Plan anual: paga la diferencia por los ${d.meses} meses que faltan, en un solo pago: ${pesos(
        d.valor,
      )}. ${nuevo.nombre} se activa cuando registres ese pago.`;
    } else if (e.pagadoHasta) {
      explicacion = `Los trabajadores adicionales se usan desde hoy. El valor nuevo (${pesos(
        nuevo.mensual,
      )} al mes) se cobra desde el siguiente mes.`;
    } else {
      explicacion = 'Está en prueba: el plan nuevo se aplica desde hoy.';
    }
  }

  const guardar = () => {
    const r = cambiarPlan(e.id, planId);
    if (r) {
      registrar({
        accion: sube ? 'Subió de plan' : 'Bajó de plan',
        detalle: `${e.nombre} · ${r.texto}`,
        antes: actual?.nombre,
        despues: nuevo.nombre,
        empresa: e.id,
      });
    }
    onCerrar();
  };

  return (
    <Modal
      titulo={`Cambiar plan · ${e.acronimo || e.nombre}`}
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            <FiX /> Cancelar
          </button>
          <button className="btn primario" disabled={!nuevo || nuevo.id === e.planId} onClick={guardar}>
            <FiCheck /> Cambiar plan
          </button>
        </>
      }
    >
      <div className="form-actividad">
        <p>
          Plan actual: <strong>{actual?.nombre}</strong> ({actual?.trabajadores} trabajadores) ·{' '}
          {e.ciclo === 'anual' ? 'anual' : 'mensual'}.
        </p>
        <label>
          <span>Plan nuevo</span>
          <select value={planId} onChange={(x) => setPlanId(x.target.value)}>
            {planes
              .filter((p) => p.activo || p.id === e.planId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} · {p.trabajadores} trabajadores · {pesos(p.mensual)}/mes
                </option>
              ))}
          </select>
        </label>
        {explicacion && <div className="aviso info">{explicacion}</div>}
      </div>
    </Modal>
  );
}

function PagoModal({ empresa: e, onCerrar }) {
  const { planes, registrarPago } = usePlataforma();
  const { usuario } = useSesion();
  const { registrar } = useBitacora();
  const hoy = aTextoFecha(new Date());
  const planRenovacion = planes.find((p) => p.id === (e.planProximo ?? e.planId));
  const [concepto, setConcepto] = useState(e.planPendiente ? 'diferencia' : e.ciclo === 'anual' ? 'anual' : 'mensual');
  const sugerido = {
    mensual: planRenovacion?.mensual,
    anual: planRenovacion?.anual ?? (planRenovacion?.mensual ?? 0) * 10,
    diferencia: e.planPendiente?.valor,
  };
  const [valor, setValor] = useState(sugerido[concepto] ?? '');
  const [fecha, setFecha] = useState(hoy);
  const [nota, setNota] = useState('');
  const base = e.pagadoHasta && e.pagadoHasta >= hoy ? sumarDias(e.pagadoHasta, 1) : hoy;
  const nuevoHasta =
    concepto === 'diferencia' ? e.pagadoHasta : sumarDias(sumarMeses(base, concepto === 'anual' ? 12 : 1), -1);

  const elegir = (c) => {
    setConcepto(c);
    setValor(sugerido[c] ?? '');
  };
  const guardar = () => {
    const r = registrarPago(e.id, { concepto, valor: Number(valor), fecha, nota: nota.trim() }, usuario.nombre);
    registrar({
      accion: 'Registró un pago',
      detalle: `${e.nombre} · ${CONCEPTOS[concepto]} · ${pesos(valor)}${nota.trim() ? ` · ${nota.trim()}` : ''}`,
      antes: e.pagadoHasta ? `Pagado hasta ${e.pagadoHasta}` : 'En prueba',
      despues: `Pagado hasta ${r?.hasta ?? e.pagadoHasta}`,
      empresa: e.id,
    });
    onCerrar();
  };

  return (
    <Modal
      titulo={`Registrar pago · ${e.acronimo || e.nombre}`}
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn" onClick={onCerrar}>
            <FiX /> Cancelar
          </button>
          <button className="btn primario" disabled={!(Number(valor) > 0) || !fecha} onClick={guardar}>
            <FiCheck /> Guardar pago
          </button>
        </>
      }
    >
      <div className="form-actividad">
        <div className="segmentos">
          <button className={concepto === 'mensual' ? 'activo' : ''} onClick={() => elegir('mensual')}>
            Mensualidad
          </button>
          <button className={concepto === 'anual' ? 'activo' : ''} onClick={() => elegir('anual')}>
            Pago anual
          </button>
          {e.planPendiente && (
            <button className={concepto === 'diferencia' ? 'activo' : ''} onClick={() => elegir('diferencia')}>
              Diferencia (subir de plan)
            </button>
          )}
        </div>
        <div className="fila-form">
          <label>
            <span>Valor pagado (COP)</span>
            <input type="number" min={0} value={valor} onChange={(x) => setValor(x.target.value)} />
          </label>
          <label>
            <span>Fecha del pago</span>
            <input type="date" value={fecha} onChange={(x) => setFecha(x.target.value)} />
          </label>
        </div>
        <label>
          <span>Nota (opcional)</span>
          <input
            value={nota}
            onChange={(x) => setNota(x.target.value)}
            placeholder="Ej.: factura 1024, transferencia Bancolombia"
          />
        </label>
        <div className="aviso info">
          {concepto === 'diferencia'
            ? 'Al guardar se activa el plan nuevo. La fecha de vencimiento no cambia.'
            : `Queda pagado hasta el ${fechaLarga(nuevoHasta)}${
                e.planProximo ? ` y pasa a ${planRenovacion?.nombre} (bajó de plan)` : ''
              }. El valor del plan se actualiza al precio vigente.`}
        </div>
      </div>
    </Modal>
  );
}
