import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Circle, Polygon, Polyline, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { colorEstado } from '../constants/estados';
import { MODOS, infoModo } from '../utils/desplazamiento';
// Marcador con la foto del trabajador (o sus iniciales) y un borde del color de su estado
function iconoTrabajador(t, seleccionado, conModo) {
  const tam = seleccionado ? 54 : 44;
  const contenido = t.foto ? `<img src="${t.foto}" alt="" />` : `<span>${t.nombres[0]}${t.apellidos[0]}</span>`;
  // Insignia con el modo de desplazamiento: 🚶 a pie · 🏍️/🚗 vehículo · ⏸️ quieto
  const m = conModo ? infoModo(t.modo, t.vehiculoTipo) : null;
  const insignia = m ? `<b class="modo" style="--m:${m.color}">${m.emoji}</b>` : '';
  return L.divIcon({
    className: '',
    html: `<div class="marcador ${seleccionado ? 'sel' : ''}" style="--color:${colorEstado[t.estado]};width:${tam}px;height:${tam}px">${contenido}${insignia}<i></i></div>`,
    iconSize: [tam, tam + 8],
    iconAnchor: [tam / 2, tam + 8],
    tooltipAnchor: [0, -tam - 6],
  });
}
// Mueve el mapa: acerca al trabajador elegido y, con "Ver a todos", encuadra a todos los del mapa
function Enfoque({ trabajadores, seleccionado, verTodos }) {
  const map = useMap();
  const sel = trabajadores.find((t) => t.id === seleccionado);
  useEffect(() => {
    if (sel) map.flyTo([sel.lat, sel.lng], Math.max(map.getZoom(), 15), { duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccionado]);
  useEffect(() => {
    const puntos = trabajadores.map((t) => [t.lat, t.lng]);
    if (puntos.length === 1) map.setView(puntos[0], 15);
    else if (puntos.length) map.fitBounds(puntos, { padding: [60, 60], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verTodos]);
  // Al entrar o salir de pantalla completa el mapa cambia de tamaño
  useEffect(() => {
    const ajustar = () => setTimeout(() => map.invalidateSize(), 150);
    document.addEventListener('fullscreenchange', ajustar);
    return () => document.removeEventListener('fullscreenchange', ajustar);
  }, [map]);
  return null;
}

export default function Mapa({
  trabajadores = [],
  geocercas = [],
  recorrido,
  seleccionado,
  onSeleccionar,
  centro = [6.2476, -75.573],
  zoom = 13,
  tramos, // recorrido partido por modo: [{ modo, puntos }]
  conModo = true, // permiso desplazamiento.ver
  enfoque = false, // Mapa en vivo: acercar al elegido y "Ver a todos"
  verTodos = 0, // cambia este número para volver a encuadrar a todos
}) {
  return (
    <MapContainer center={centro} zoom={zoom} className="mapa" scrollWheelZoom>
      {/* Mapas de OpenStreetMap: válidos para desarrollo. En producción usar Protomaps propio. */}
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {enfoque && <Enfoque trabajadores={trabajadores} seleccionado={seleccionado} verTodos={verTodos} />}

      {geocercas.map((g) => {
        const estilo = {
          color: g.tipo === 'zona_permitida' ? '#7c3aed' : '#0891b2',
          weight: 2,
          fillOpacity: 0.12,
          dashArray: g.tipo === 'zona_permitida' ? '6 4' : undefined,
        };
        return g.forma === 'circulo' && g.centro ? (
          <Circle key={g.id} center={g.centro} radius={g.radio ?? 100} pathOptions={estilo}>
            <Tooltip>{g.nombre}</Tooltip>
          </Circle>
        ) : (
          <Polygon key={g.id} positions={g.puntos ?? []} pathOptions={estilo}>
            <Tooltip>{g.nombre}</Tooltip>
          </Polygon>
        );
      })}

      {recorrido && !tramos && <Polyline positions={recorrido} pathOptions={{ color: '#ea580c', weight: 4 }} />}
      {/* Recorrido con un color por modo: verde punteado a pie, azul en vehículo */}
      {tramos?.map((tr, i) => (
        <Polyline
          key={`t${i}`}
          positions={tr.puntos}
          pathOptions={{
            color: conModo ? (MODOS[tr.modo]?.color ?? '#ea580c') : '#ea580c',
            weight: 4,
            dashArray: conModo ? (MODOS[tr.modo]?.guiones ?? undefined) : undefined,
          }}
        >
          {conModo && <Tooltip sticky>{MODOS[tr.modo]?.texto}</Tooltip>}
        </Polyline>
      ))}

      {trabajadores.map((t) => (
        <Marker
          key={t.id}
          position={[t.lat, t.lng]}
          icon={iconoTrabajador(t, seleccionado === t.id, conModo)}
          zIndexOffset={seleccionado === t.id ? 1000 : 0}
          eventHandlers={{ click: () => onSeleccionar?.(t.id) }}
        >
          <Tooltip direction="top">
            <strong>
              {t.nombres} {t.apellidos}
            </strong>
            <br />
            {t.vehiculoPlaca ?? 'Sin vehículo'} · {t.velocidad} km/h · {t.bateria} %
            {conModo && t.modo && (
              <>
                <br />
                {infoModo(t.modo, t.vehiculoTipo).emoji} {infoModo(t.modo, t.vehiculoTipo).texto}
              </>
            )}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
