import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix default leaflet marker icon issue
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const MapRecenter = ({ center, zoom }) => {
  const map = useMap();
  useEffect(() => {
    if (Array.isArray(center) && center.length === 2 && !Number.isNaN(center[0]) && !Number.isNaN(center[1])) {
      map.setView(center, zoom, { animate: true });
    }
  }, [center, zoom, map]);
  return null;
};

const MapComponent = ({
  center = [20.5937, 78.9629],
  zoom = 4,
  markers = [],
  routePositions = [],
  height = '450px',
  showRadius = true,
}) => {
  return (
    <div
      style={{ height }}
      className="w-full rounded-2xl overflow-hidden shadow-editorial border border-[#CBB89E]/50 dark:border-[#CBB89E]/20 relative z-10"
    >
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <MapRecenter center={center} zoom={zoom} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {markers.map((m, idx) => (
          <Marker key={`${m.title}-${idx}`} position={[m.lat, m.lng]}>
            <Popup className="custom-leaflet-popup">
              <div className="w-56 text-[#171A18]">
                {m.image && (
                  <img
                    src={m.image}
                    alt={m.title}
                    className="w-full h-28 object-cover"
                    loading="lazy"
                  />
                )}
                <div className="p-3 space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C7754E] block">
                    {m.category || 'Destination'}
                  </span>
                  <h4 className="font-editorial text-lg font-semibold text-[#142D27] leading-tight">
                    {m.title}
                  </h4>
                  {(m.subtitle || m.category) && (
                    <p className="text-[11px] text-[#48504B]">{m.subtitle || m.category}</p>
                  )}
                  {m.price != null && (
                    <p className="text-xs font-bold text-[#142D27] pt-1">
                      ${m.price} {m.category === 'Hotels' ? '/ night' : '/ day est.'}
                    </p>
                  )}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        {routePositions.length > 1 && (
          <Polyline
            positions={routePositions}
            pathOptions={{ color: '#C7754E', weight: 3, opacity: 0.85, dashArray: '8, 8' }}
          />
        )}

        {showRadius && (
          <Circle
            center={center}
            radius={45000}
            pathOptions={{ color: '#142D27', fillColor: '#142D27', fillOpacity: 0.1 }}
          />
        )}
      </MapContainer>
    </div>
  );
};

export default MapComponent;
