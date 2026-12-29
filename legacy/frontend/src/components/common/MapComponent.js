import React from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Fix for default marker icons in Leaflet with React
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const MapComponent = ({ center = [33.6844, 73.0479], zoom = 13, markers = [], circles = [], heatmapData = [] }) => {
  return (
    <div style={{ height: '400px', width: '100%', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.05)' }}>
      <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        {markers.map((marker, idx) => (
          <Marker key={idx} position={marker.position}>
            <Popup>{marker.text}</Popup>
          </Marker>
        ))}
        {circles.map((circle, idx) => (
          <Circle
            key={idx}
            center={circle.center}
            radius={circle.radius}
            pathOptions={{ color: circle.color, fillColor: circle.color, fillOpacity: 0.4 }}
          >
            <Popup>{circle.text}</Popup>
          </Circle>
        ))}
        {heatmapData.map((point, idx) => (
          <Circle
            key={`heat-${idx}`}
            center={[point.latitude, point.longitude]}
            radius={200}
            pathOptions={{ 
              color: point.risk_score > 80 ? '#FF3131' : point.risk_score > 50 ? '#FF7A26' : '#FFFF00',
              fillColor: point.risk_score > 80 ? '#FF3131' : point.risk_score > 50 ? '#FF7A26' : '#FFFF00',
              fillOpacity: point.risk_score / 150,
              stroke: false
            }}
          />
        ))}
      </MapContainer>
    </div>
  );
};

export default MapComponent;
