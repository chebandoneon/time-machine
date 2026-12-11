import type { MapLayer } from "../state/store";

/**
 * Base maps. All three are modern maps: the app never draws invented historical borders, so history
 * is shown by what stood where, not by repainting the map.
 *
 * "Atlas" (CARTO Voyager) needs a CARTO basemaps key (free tier; request one at
 * carto.com/basemaps/apikey). The key is sent with every tile request, so it is visible to anyone
 * using the site: protect it with website restrictions in the CARTO dashboard, and supply it at build
 * time as VITE_CARTO_API_KEY, never in the source. Without a key, Atlas is not offered.
 * OSM's public tiles are for light use; a busy public site needs its own tile provider (see README).
 */
export interface TileSource { name: string; url: string; attribution: string; maxZoom: number; subdomains?: string }

const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const LAYERS: Record<MapLayer, TileSource> = {
  atlas: {
    name: "Atlas",
    url: "https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    attribution: `${OSM} © <a href="https://carto.com/attributions">CARTO</a>`,
    maxZoom: 20,
  },
  streets: {
    name: "Streets",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: OSM,
    maxZoom: 19,
  },
  satellite: {
    name: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxZoom: 19,
  },
};

/** The layers that can actually be shown with this build's configuration. */
export function availableLayers(cartoKey: string | null): MapLayer[] {
  return (Object.keys(LAYERS) as MapLayer[]).filter((l) => l !== "atlas" || !!cartoKey);
}

/** A saved preference for a layer this build cannot show falls back to Streets. */
export const resolveLayer = (layer: MapLayer, cartoKey: string | null): MapLayer =>
  availableLayers(cartoKey).includes(layer) ? layer : "streets";

export function tileSource(layer: MapLayer, cartoKey: string | null): TileSource {
  const src = LAYERS[layer];
  if (layer !== "atlas" || !cartoKey) return src;
  return { ...src, url: `${src.url}?key=${encodeURIComponent(cartoKey)}` };
}
