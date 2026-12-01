import { useEffect, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Circle,
  Polygon,
  Polyline,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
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
// Grupo de trabajadores cercanos: círculo con el número y puntos con el color de cada estado
function iconoGrupo(grupo) {
  const tam = grupo.length >= 10 ? 52 : 46;
  const puntos = grupo
    .slice(0, 6)
    .map((t) => `<b style="background:${colorEstado[t.estado]}"></b>`)
    .join('');
  return L.divIcon({
    className: '',
    html: `<div class="grupo-marcador" style="width:${tam}px;height:${tam}px"><strong>${grupo.length}</strong><span>${puntos}</span></div>`,
    iconSize: [tam, tam],
    iconAnchor: [tam / 2, tam / 2],
    tooltipAnchor: [0, -tam / 2],
  });
}
// Visita del día: cumplida (verde), pendiente (naranja) o atrasada / no cumplida (rojo)
const COLOR_VISITA = { cumplida: '#16a34a', pendiente: '#ea580c', atrasada: '#dc2626', no_cumplida: '#dc2626' };
function iconoVisita(v) {
  return L.divIcon({
    className: '',
    html: `<div class="visita-marcador" style="--c:${COLOR_VISITA[v.estado]}"><i></i></div>`,
    iconSize: [22, 28],
    iconAnchor: [11, 28],
    tooltipAnchor: [0, -26],
  });
}
const iconoReferencia = L.divIcon({
  className: '',
  html: '<div class="referencia-marcador"></div>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

// Agrupa los trabajadores que en pantalla quedan a menos de 46 px (se recalcula al acercar o mover el mapa).
// Así, con 50 o 100 trabajadores, el mapa no se vuelve un montón de fotos encima de otras.
const DISTANCIA_GRUPO = 46;
function MarcadoresAgrupados({ trabajadores, seleccionado, onSeleccionar, conModo }) {
  const map = useMap();
  const [, setVista] = useState(0);
  useMapEvents({ zoomend: () => setVista((n) => n + 1), moveend: () => setVista((n) => n + 1) });
  const grupos = [];
  for (const t of trabajadores) {
    if (t.id === seleccionado) {
      grupos.push([t]); // el elegido siempre se ve solo
      continue;
    }
    const p = map.latLngToContainerPoint([t.lat, t.lng]);
    const cerca = grupos.find(
      (g) => g[0].id !== seleccionado && Math.hypot(g.p.x - p.x, g.p.y - p.y) < DISTANCIA_GRUPO,
    );
    if (cerca) cerca.push(t);
    else {
      const g = [t];
      g.p = p;
      grupos.push(g);
    }
  }
  return grupos.map((g) =>
    g.length === 1 ? (
      <MarcadorTrabajador
        key={g[0].id}
        t={g[0]}
        seleccionado={seleccionado}
        onSeleccionar={onSeleccionar}
        conModo={conModo}
      />
    ) : (
      <Marker
        key={g.map((t) => t.id).join('-')}
        position={[g.reduce((s, t) => s + t.lat, 0) / g.length, g.reduce((s, t) => s + t.lng, 0) / g.length]}
        icon={iconoGrupo(g)}
        eventHandlers={{
          click: () =>
            map.fitBounds(
              g.map((t) => [t.lat, t.lng]),
              { padding: [80, 80], maxZoom: 18 },
            ),
        }}
      >
        <Tooltip direction="top">
          <strong>{g.length} trabajadores</strong>
          <br />
          {g
            .slice(0, 5)
            .map((t) => `${t.nombres} ${t.apellidos}`)
            .join(', ')}
          {g.length > 5 ? '…' : ''}
          <br />
          <small>Toca para acercar</small>
        </Tooltip>
      </Marker>
    ),
  );
}

function MarcadorTrabajador({ t, seleccionado, onSeleccionar, conModo }) {
  return (
    <Marker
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
  );
}

// Clic en el mapa (para "¿Quién está más cerca?")
function ClicMapa({ onClic }) {
  useMapEvents({ click: (e) => onClic(e.latlng.lat, e.latlng.lng) });
  return null;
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
  agrupar = false, // Mapa en vivo: agrupar los trabajadores que quedan muy juntos
  visitas = [], // visitas de hoy: { id, lat, lng, estado, titulo, punto, trabajador, hora }
  onClicMapa, // si llega, un clic en el mapa marca un punto
  puntoReferencia, // { lat, lng, texto }: punto de "¿Quién está más cerca?"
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

      {visitas.map((v) => (
        <Marker key={v.id} position={[v.lat, v.lng]} icon={iconoVisita(v)} zIndexOffset={-500}>
          <Tooltip direction="top">
            <strong>{v.punto}</strong>
            <br />
            {v.titulo} · {v.trabajador}
            <br />
            {v.hora} · {v.textoEstado}
          </Tooltip>
        </Marker>
      ))}

      {onClicMapa && <ClicMapa onClic={onClicMapa} />}
      {puntoReferencia && (
        <Marker position={[puntoReferencia.lat, puntoReferencia.lng]} icon={iconoReferencia} zIndexOffset={2000}>
          <Tooltip direction="top" permanent>
            {puntoReferencia.texto || 'Punto elegido'}
          </Tooltip>
        </Marker>
      )}

      {agrupar ? (
        <MarcadoresAgrupados
          trabajadores={trabajadores}
          seleccionado={seleccionado}
          onSeleccionar={onSeleccionar}
          conModo={conModo}
        />
      ) : (
        trabajadores.map((t) => (
          <MarcadorTrabajador
            key={t.id}
            t={t}
            seleccionado={seleccionado}
            onSeleccionar={onSeleccionar}
            conModo={conModo}
          />
        ))
      )}
    </MapContainer>
  );
}
