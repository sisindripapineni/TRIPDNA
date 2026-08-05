import React from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline } from 'react-leaflet';
import L from 'leaflet';

// Fix default leaflet marker icon issue
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const MapComponent = ({ center = [20.5937, 78.9629], zoom = 4, markers = [], routePositions = [], height = "450px" }) => {
  return (
    <div style={{ height }} className="w-full rounded-2xl overflow-hidden shadow-2xl border border-slate-700/60 relative z-10">
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {markers.map((m, idx) => (
          <Marker key={idx} position={[m.lat, m.lng]}>
            <Popup className="custom-leaflet-popup">
              <div className="p-1 max-w-xs text-slate-900">
                {m.image && (
                  <img src={m.image} alt={m.title} className="w-full h-24 object-cover rounded-lg mb-2" />
                )}
                <h4 className="font-bold text-sm text-indigo-900">{m.title}</h4>
                <p className="text-xs text-slate-600 font-medium">{m.subtitle || m.category}</p>
                {m.price && (
                  <p className="text-xs font-bold text-emerald-600 mt-1">${m.price} / night</p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}

        {routePositions.length > 1 && (
          <Polyline
            positions={routePositions}
            pathOptions={{ color: '#6366f1', weight: 4, opacity: 0.8, dashArray: '8, 8' }}
          />
        )}

        <Circle
          center={center}
          radius={50000}
          pathOptions={{ color: '#6366f1', fillColor: '#6366f1', fillOpacity: 0.15 }}
        />
      </MapContainer>
    </div>
  );
};

export default MapComponent;
