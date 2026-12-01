import { useState } from 'react';
import { FiAlertTriangle, FiCheck, FiTrash2, FiUpload, FiX } from 'react-icons/fi';
import Modal from '../Modal';
import MapaSelector from '../MapaSelector';
import { CamposAdministrador, erroresAdministrador } from './Solicitudes';
import {
  DEPARTAMENTOS,
  DIAS_ADICIONALES_DEFECTO,
  DIAS_CONSULTA_DEFECTO,
  DIAS_PRUEBA_DEFECTO,
  MUNICIPIOS_SUGERIDOS,
  digitoVerificacion,
  pesos,
} from '../../config/planes';
import { buscarCoincidencias, usePlataforma } from '../../context/PlataformaContext';
import { useConfig } from '../../context/ConfigContext';

const esCorreo = (c) => /^\S+@\S+\.\S+$/.test(String(c ?? '').trim());
const digitos = (v) => String(v ?? '').replace(/\D/g, '');
const CONTACTO = { nombre: '', cargo: '', telefono: '' };

// Formulario para crear o editar una empresa (cliente). Solo el administrador de la aplicación.
// Al crear también se piden el administrador de la empresa, el plan, los días de prueba y los adicionales.
// onGuardar(datos, logo) — logo: imagen nueva, null para quitarlo o undefined si no cambió.
export default function EmpresaFormModal({ empresa = {}, onCerrar, onGuardar }) {
  const nueva = !empresa.id;
  const { empresas, planes } = usePlataforma();
  const { logos } = useConfig();
  const [f, setF] = useState({
    tipo: empresa.tipo ?? 'juridica',
    nombre: empresa.nombre ?? '',
    acronimo: empresa.acronimo ?? '',
    documento: empresa.documento ?? '',
    dv: empresa.dv ?? '',
    direccion: empresa.direccion ?? '',
    departamento: empresa.departamento ?? 'Antioquia',
    municipio: empresa.municipio ?? 'Medellín',
    lat: empresa.lat ?? null,
    lng: empresa.lng ?? null,
    correoEmpresa: empresa.correoEmpresa ?? '',
    correoFacturacion: empresa.correoFacturacion ?? '',
    telefono: empresa.telefono ?? '',
    contactos: empresa.contactos ?? [CONTACTO, CONTACTO],
    representante: empresa.representante ?? { nombre: '', cedula: '', correo: '' },
    administrador: empresa.administrador ?? { nombre: '', cedula: '', cargo: '', telefono: '', correo: '' },
    planId: empresa.planId ?? 'p4',
    diasPrueba: empresa.diasPrueba ?? DIAS_PRUEBA_DEFECTO,
    diasAdicionales: empresa.diasAdicionales ?? DIAS_ADICIONALES_DEFECTO,
    diasConsulta: empresa.diasConsulta ?? DIAS_CONSULTA_DEFECTO,
  });
  const [logo, setLogo] = useState(undefined);
  const [errorLogo, setErrorLogo] = useState(null);
  const [revisado, setRevisado] = useState(false);
  const juridica = f.tipo === 'juridica';
  const campo = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const sub = (k, sk) => (e) => setF({ ...f, [k]: { ...f[k], [sk]: e.target.value } });
  const contacto = (i, k) => (e) =>
    setF({ ...f, contactos: f.contactos.map((c, j) => (j === i ? { ...c, [k]: e.target.value } : c)) });
  // Persona natural: el representante legal es el mismo cliente
  const datos = juridica
    ? f
    : { ...f, dv: '', representante: { nombre: f.nombre, cedula: f.documento, correo: f.correoEmpresa } };

  const dvCalculado = digitoVerificacion(f.documento);
  const coincidencias = buscarCoincidencias(datos, empresas, empresa.id);
  const repetida = coincidencias.find((c) =>
    c.motivos.some((m) => m.startsWith('mismo NIT') || m.startsWith('mismo número')),
  );

  const faltan = [
    f.nombre.trim().length < 3 && (juridica ? 'la razón social' : 'el nombre'),
    digitos(f.documento).length < (juridica ? 9 : 6) && (juridica ? 'el NIT (9 dígitos)' : 'la cédula'),
    juridica && f.dv !== dvCalculado && `el dígito de verificación (según el NIT debe ser ${dvCalculado})`,
    f.direccion.trim().length < 5 && 'la dirección',
    !f.municipio.trim() && 'el municipio',
    !esCorreo(f.correoEmpresa) && 'el correo de la empresa',
    !esCorreo(f.correoFacturacion) && 'el correo de facturación',
    digitos(f.telefono).length < 7 && 'el teléfono principal',
    f.contactos.some(
      (c) => (c.nombre || c.telefono) && (!c.nombre.trim() || !c.cargo.trim() || digitos(c.telefono).length < 7),
    ) && 'nombre, cargo y teléfono completos en los contactos adicionales',
    juridica && f.representante.nombre.trim().length < 5 && 'el representante legal',
    juridica && digitos(f.representante.cedula).length < 6 && 'la cédula del representante',
    juridica && !esCorreo(f.representante.correo) && 'el correo del representante',
    ...(nueva ? erroresAdministrador(f.administrador) : []),
    repetida && 'otro NIT o cédula (ya existe esa empresa: una sola prueba por NIT o cédula)',
    !repetida && coincidencias.length > 0 && !revisado && 'confirmar que revisaste las coincidencias',
  ].filter(Boolean);

  const elegirLogo = (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) return setErrorLogo('El logo debe ser una imagen.');
    if (archivo.size > 1024 * 1024) return setErrorLogo('El logo pesa más de 1 MB.');
    const lector = new FileReader();
    lector.onload = () => {
      setErrorLogo(null);
      setLogo(lector.result);
    };
    lector.readAsDataURL(archivo);
  };
  const logoVisible = logo === undefined ? logos[empresa.id] : logo;

  return (
    <Modal
      ancho="grande"
      titulo={nueva ? 'Nueva empresa (cliente)' : `Editar ${empresa.acronimo || empresa.nombre}`}
      onCerrar={onCerrar}
      pie={
        <>
          {faltan.length > 0 && (
            <small className="nota pie-faltan">
              Falta: {faltan[0]}
              {faltan.length > 1 ? ` y ${faltan.length - 1} más` : ''}.
            </small>
          )}
          <button className="btn" onClick={onCerrar}>
            <FiX /> Cancelar
          </button>
          <button
            className="btn primario"
            disabled={faltan.length > 0}
            onClick={() =>
              onGuardar(
                {
                  ...datos,
                  documento: digitos(f.documento),
                  diasPrueba: Number(f.diasPrueba) || 0,
                  diasAdicionales: Number(f.diasAdicionales) || 0,
                  diasConsulta: Number(f.diasConsulta) || 0,
                },
                logo,
              )
            }
          >
            <FiCheck /> {nueva ? 'Crear y enviar acceso al administrador' : 'Guardar cambios'}
          </button>
        </>
      }
    >
      <div className="form-empresa">
        <section>
          <h3 className="subtitulo">Tipo de cliente</h3>
          <div className="segmentos">
            <button className={juridica ? 'activo' : ''} onClick={() => setF({ ...f, tipo: 'juridica' })}>
              Persona jurídica (empresa)
            </button>
            <button className={!juridica ? 'activo' : ''} onClick={() => setF({ ...f, tipo: 'natural' })}>
              Persona natural
            </button>
          </div>
        </section>

        <section>
          <h3 className="subtitulo">Datos del cliente</h3>
          <div className="grid-form">
            <label className="col2">
              {juridica ? 'Razón social' : 'Nombre completo'}
              <input value={f.nombre} onChange={campo('nombre')} />
            </label>
            <label>
              Nombre corto o acrónimo
              <input value={f.acronimo} onChange={campo('acronimo')} placeholder="Ej.: Andina" />
            </label>
            {juridica ? (
              <div className="nit">
                <label>
                  NIT (sin dígito de verificación)
                  <input
                    value={f.documento}
                    onChange={campo('documento')}
                    inputMode="numeric"
                    placeholder="900456789"
                  />
                </label>
                <label>
                  DV
                  <input value={f.dv} onChange={campo('dv')} maxLength={1} inputMode="numeric" />
                </label>
                {f.documento && f.dv && f.dv !== dvCalculado && (
                  <small className="texto-danger col-nit">
                    El dígito de verificación de ese NIT es {dvCalculado}. Revisa el NIT o el DV.
                  </small>
                )}
              </div>
            ) : (
              <label>
                Cédula
                <input value={f.documento} onChange={campo('documento')} inputMode="numeric" />
              </label>
            )}
          </div>
        </section>

        <section>
          <h3 className="subtitulo">Logo</h3>
          <div className="logo-form">
            <div className="logo-caja">
              {logoVisible ? <img src={logoVisible} alt="Logo" /> : <span>Sin logo</span>}
            </div>
            <div>
              <label className="btn">
                <FiUpload /> {logoVisible ? 'Cambiar logo' : 'Subir logo'}
                <input type="file" accept="image/*" hidden onChange={elegirLogo} />
              </label>
              {logoVisible && (
                <button className="btn enlace-peligro" onClick={() => setLogo(null)}>
                  <FiTrash2 /> Quitar
                </button>
              )}
              <small className="nota bloque">
                Se ve arriba en la app de los trabajadores. Imagen horizontal, PNG recomendado, máximo 1 MB.
              </small>
              {errorLogo && <small className="texto-danger bloque">{errorLogo}</small>}
            </div>
          </div>
        </section>

        <section>
          <h3 className="subtitulo">Dirección y ubicación</h3>
          <div className="grid-form">
            <label className="col2">
              Dirección
              <input value={f.direccion} onChange={campo('direccion')} placeholder="Cra. 43A # 1-50, oficina 802" />
            </label>
            <label>
              Departamento
              <select value={f.departamento} onChange={campo('departamento')}>
                {DEPARTAMENTOS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label>
              Municipio
              <input value={f.municipio} onChange={campo('municipio')} list="municipios" />
              <datalist id="municipios">
                {MUNICIPIOS_SUGERIDOS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </label>
          </div>
          <small className="nota">Haz clic en el mapa para marcar la ubicación (puedes arrastrar el pin).</small>
          <MapaSelector
            tipo="obra"
            alto={220}
            puntos={f.lat != null ? [{ lat: f.lat, lng: f.lng, nombre: 'Ubicación del cliente' }] : []}
            onClic={(lat, lng) => setF({ ...f, lat, lng })}
            onMoverPunto={(_, lat, lng) => setF({ ...f, lat, lng })}
          />
        </section>

        <section>
          <h3 className="subtitulo">Contacto</h3>
          <div className="grid-form">
            <label>
              Correo de la {juridica ? 'empresa' : 'persona'}
              <input value={f.correoEmpresa} onChange={campo('correoEmpresa')} />
            </label>
            <label>
              Correo de facturación
              <input value={f.correoFacturacion} onChange={campo('correoFacturacion')} />
            </label>
            <label>
              Teléfono principal
              <input value={f.telefono} onChange={campo('telefono')} />
            </label>
          </div>
          {f.contactos.map((c, i) => (
            <div className="grid-3" key={i}>
              <label>
                Contacto adicional {i + 1}: nombre
                <input value={c.nombre} onChange={contacto(i, 'nombre')} />
              </label>
              <label>
                Cargo
                <input value={c.cargo} onChange={contacto(i, 'cargo')} />
              </label>
              <label>
                Teléfono
                <input value={c.telefono} onChange={contacto(i, 'telefono')} />
              </label>
            </div>
          ))}
        </section>

        {juridica && (
          <section>
            <h3 className="subtitulo">Representante legal</h3>
            <div className="grid-3">
              <label>
                Nombre
                <input value={f.representante.nombre} onChange={sub('representante', 'nombre')} />
              </label>
              <label>
                Cédula
                <input value={f.representante.cedula} onChange={sub('representante', 'cedula')} inputMode="numeric" />
              </label>
              <label>
                Correo
                <input value={f.representante.correo} onChange={sub('representante', 'correo')} />
              </label>
            </div>
            <small className="nota">
              El correo del representante y el de la empresa son los únicos que valen como soporte para cambiar de
              administrador.
            </small>
          </section>
        )}

        <section>
          <h3 className="subtitulo">Administrador de la plataforma en la empresa</h3>
          {nueva ? (
            <CamposAdministrador valor={f.administrador} onCambio={(administrador) => setF({ ...f, administrador })} />
          ) : (
            <p className="nota">
              {empresa.administrador?.nombre} · {empresa.administrador?.correo}. Para cambiarlo se crea una solicitud
              (pestaña Administrador de la ficha).
            </p>
          )}
        </section>

        {nueva && (
          <section>
            <h3 className="subtitulo">Plan y prueba gratis</h3>
            <div className="grid-4">
              <label>
                Plan
                <select value={f.planId} onChange={campo('planId')}>
                  {planes
                    .filter((p) => p.activo)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} · {p.trabajadores} trab. · {pesos(p.mensual)}/mes
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Días de prueba gratis
                <input type="number" min={0} max={90} value={f.diasPrueba} onChange={campo('diasPrueba')} />
              </label>
              <label>
                Días adicionales al vencer el pago
                <input type="number" min={0} max={60} value={f.diasAdicionales} onChange={campo('diasAdicionales')} />
              </label>
              <label>
                Días de consulta si se suspende
                <input type="number" min={0} max={180} value={f.diasConsulta} onChange={campo('diasConsulta')} />
              </label>
            </div>
            <small className="nota">
              La empresa arranca con las plantillas de perfiles SG-SST y Trabajador. Con Supabase, al administrador le
              llega un correo para crear su contraseña.
            </small>
          </section>
        )}

        {coincidencias.length > 0 && (
          <div className={`aviso ${repetida ? 'error' : 'advertencia'}`}>
            <strong>
              <FiAlertTriangle /> {repetida ? 'Esta empresa ya existe' : 'Posible prueba repetida'}
            </strong>
            <ul className="lista-coincidencias">
              {coincidencias.map((c) => (
                <li key={c.empresa.id}>
                  <strong>{c.empresa.acronimo || c.empresa.nombre}</strong>: {c.motivos.join(', ')}.
                </li>
              ))}
            </ul>
            {!repetida && (
              <label className="check">
                <input type="checkbox" checked={revisado} onChange={(e) => setRevisado(e.target.checked)} /> Revisé las
                coincidencias y quiero continuar
              </label>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
