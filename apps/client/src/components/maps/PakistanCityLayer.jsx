import React from 'react';
import { CircleMarker, Tooltip } from 'react-leaflet';
import { CITIES, PAKISTAN_CENTER } from '../../config/pakistanLocations';

/**
 * English city labels for every platform map.
 *
 * The basemap tiles may spell a city in the local script; this layer draws
 * the English name over the correct coordinates, so the map a user reads
 * always says "Lahore", "Karachi", "Peshawar" — never a name they have to
 * transliterate. Because it is built from the shared reference data, the
 * label and the marker always sit on the real location of that city.
 *
 * Drop it into any react-leaflet `MapContainer`:
 *
 *   <MapContainer center={[...]} zoom={5}>
 *       <TileLayer ... />
 *       <PakistanCityLayer />
 *       ...
 *   </MapContainer>
 *
 * Props:
 *   size     — marker radius (default 3)
 *   fontSize — label size in px (default 10)
 *   zoomOnlyBelow — hide labels once the map is zoomed in past this zoom
 *                   (default 8, so a city-scale map is not covered in dots)
 */
export default function PakistanCityLayer({ size = 3, fontSize = 10, zoomOnlyBelow = 8 }) {
    return (
        <>
            {CITIES.map((city) => (
                <CircleMarker
                    key={`${city.province}-${city.name}`}
                    center={[city.latitude, city.longitude]}
                    radius={size}
                    pathOptions={{
                        color: '#1e40af',
                        fillColor: '#3b82f6',
                        fillOpacity: 0.9,
                        weight: 1
                    }}
                    eventHandlers={{
                        // Hide/show the label with the zoom level.
                        add: (e) => {
                            const map = e.target._map;
                            const apply = () => {
                                if (map.getZoom() > zoomOnlyBelow) e.target.getElement()?.style.setProperty('visibility', 'hidden');
                                else e.target.getElement()?.style.setProperty('visibility', 'visible');
                            };
                            map.on('zoomend', apply);
                            apply();
                        }
                    }}
                >
                    <Tooltip
                        direction="top"
                        offset={[0, -6]}
                        opacity={1}
                        className="sp-city-label"
                        permanent
                    >
                        <span style={{ fontSize, color: '#1f2937', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {city.name}
                        </span>
                    </Tooltip>
                </CircleMarker>
            ))}
        </>
    );
}

export { PAKISTAN_CENTER };
