/**
 * Shared map tile configuration.
 *
 * The platform renders the international (English) raster tiles: OpenStreetMap
 * data served by Wikimedia with Latin/English place names. The default OSM
 * raster shows each region's local script, which put the Pakistani city names
 * on this platform's maps in Urdu — the operational interface of a Pakistani
 * police platform is in English, so the tiles must agree with the labels,
 * markers, dropdowns and search results drawn on top of them.
 *
 * OSM's tile usage policy asks for a valid identifying user agent and no more
 * than a light number of requests; the attribution below must be kept.
 */

export const OSM_TILE_URL = 'https://maps.wikimedia.org/osm-intl/{z}/{x}/{y}.png';

export const OSM_SUBDOMAINS = '';

export const OSM_ATTRIBUTION =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const OSM_MAX_ZOOM = 19;

/** Tile options for the raw Leaflet API (`L.tileLayer`). */
export const OSM_TILE_OPTIONS = {
    attribution: OSM_ATTRIBUTION,
    maxZoom: OSM_MAX_ZOOM,
    crossOrigin: true
};
