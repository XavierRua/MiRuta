import { useState } from 'react';
import { FiCrosshair, FiSearch, FiX } from 'react-icons/fi';
import Avatar from '../Avatar';
import { buscarDireccion } from '../../services/geocodificacion';

// Distancia en línea recta entre dos puntos (km), fórmula del haversine
export function distanciaKm(a, b) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
const textoKm = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace('.', ',')} km`);

// "¿Quién está más cerca?": escribe una dirección o toca un punto en el mapa, y salen los trabajadores en su
// jornada ordenados por distancia (en línea recta; el camino real puede ser más largo).
export default function CercaniaPanel({ punto, onPunto, trabajadores, onElegir, onCerrar }) {
  const [texto, setTexto] = useState('');
  const [opciones, setOpciones] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState(null);

  const buscar = async () => {
    if (texto.trim().length < 4) return;
    setBuscando(true);
    setError(null);
    try {
      const r = await buscarDireccion(`${texto}, Colombia`);
      setOpciones(r);
      if (!r.length) setError('No encontramos esa dirección. Prueba con otra o toca el punto en el mapa.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBuscando(false);
    }
  };

  const cercanos = punto
    ? trabajadores
        .map((t) => ({ t, km: distanciaKm(punto, t) }))
        .sort((a, b) => a.km - b.km)
        .slice(0, 6)
    : [];

  return (
    <div className="cercania">
      <div className="cercania-cab">
        <strong>
          <FiCrosshair /> ¿Quién está más cerca?
        </strong>
        <button className="icono" onClick={onCerrar} title="Cerrar">
          <FiX />
        </button>
      </div>
      <div className="cercania-buscar">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && buscar()}
          placeholder="Dirección (ej.: Cra. 70 #44-15, Medellín)"
        />
        <button className="btn peq" onClick={buscar} disabled={buscando}>
          <FiSearch /> {buscando ? 'Buscando…' : 'Buscar'}
        </button>
      </div>
      <small className="nota">o toca un punto en el mapa</small>
      {error && <div className="aviso error">{error}</div>}
      {opciones.length > 0 && (
        <ul className="cercania-opciones">
          {opciones.map((o) => (
            <li key={`${o.lat}${o.lng}`}>
              <button
                onClick={() => {
                  onPunto({ lat: o.lat, lng: o.lng, texto: o.nombre.split(',').slice(0, 2).join(',') });
                  setOpciones([]);
                }}
              >
                {o.nombre}
              </button>
            </li>
          ))}
        </ul>
      )}

      {punto && (
        <>
          <small className="nota">
            Desde: <strong>{punto.texto || `${punto.lat.toFixed(5)}, ${punto.lng.toFixed(5)}`}</strong> · distancia en
            línea recta
          </small>
          <ul className="cercania-lista">
            {cercanos.map(({ t, km }, i) => (
              <li key={t.id}>
                <button onClick={() => onElegir(t.id)}>
                  <em>{i + 1}</em>
                  <Avatar nombres={t.nombres} apellidos={t.apellidos} foto={t.foto} tam={28} />
                  <span>
                    <strong>
                      {t.nombres} {t.apellidos}
                    </strong>
                    <small className="bloque">{t.vehiculoPlaca ?? 'Sin vehículo'}</small>
                  </span>
                  <b>{textoKm(km)}</b>
                </button>
              </li>
            ))}
            {cercanos.length === 0 && <li className="nota">No hay trabajadores en su jornada.</li>}
          </ul>
        </>
      )}
    </div>
  );
}
