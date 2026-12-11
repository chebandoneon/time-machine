import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { Coordinate, HistoricalEvent, UNCERTAINTY_RADIUS } from "../core/model";
import { Snapshot } from "../core/query";
import type { MapLayer } from "../state/store";
import { CATEGORY_ICON, EVENT_ICON, categoryColor, iconSVG } from "./icons";

/**
 * Base maps. All three are modern maps: the app never draws invented historical borders, so history
 * is shown by what stood where, not by repainting the map.
 * Tile usage: OSM's public tiles are for light use; a production deployment with real traffic should
 * use its own or a commercial tile provider (see README).
 */
export const LAYERS: Record<MapLayer, { name: string; url: string; attribution: string; maxZoom: number; subdomains?: string }> = {
  atlas: {
    name: "Atlas",
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors © <a href="https://carto.com/attributions">CARTO</a>',
    maxZoom: 20, subdomains: "abcd",
  },
  streets: {
    name: "Streets",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  satellite: {
    name: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxZoom: 19,
  },
};

const ll = (c: Coordinate): L.LatLngExpression => [c.latitude, c.longitude];

export interface MapEventPin { event: HistoricalEvent; coordinate: Coordinate }

export interface MapViewProps {
  center: Coordinate;
  zoom: number;
  layer: MapLayer;
  snapshots?: Snapshot[];
  events?: MapEventPin[];
  showUncertainty?: boolean;
  selectedId?: string | null;
  userLocation?: Coordinate | null;
  onSelectPlace?: (id: string) => void;
  onSelectEvent?: (id: string) => void;
  onMapTap?: () => void;
  /** Changing this number flies the map to `center` / `zoom`. */
  flyKey?: number;
  interactive?: boolean;
  visible?: boolean;
  className?: string;
  /** Receives the map instance (for "use map centre"). */
  mapRef?: React.MutableRefObject<L.Map | null>;
}

export function MapView(props: MapViewProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const overlay = useRef<L.LayerGroup | null>(null);
  const handlers = useRef(props);
  handlers.current = props;
  const [tileErrors, setTileErrors] = useState(0);
  const [tileLoaded, setTileLoaded] = useState(false);

  useEffect(() => {
    if (!el.current) return;
    const interactive = props.interactive !== false;
    const m = L.map(el.current, {
      center: ll(props.center), zoom: props.zoom, zoomControl: false, attributionControl: true,
      dragging: interactive, scrollWheelZoom: interactive, touchZoom: interactive, doubleClickZoom: interactive, boxZoom: false, keyboard: interactive,
    });
    m.attributionControl.setPrefix(false);
    overlay.current = L.layerGroup().addTo(m);
    m.on("click", () => handlers.current.onMapTap?.());
    map.current = m;
    if (props.mapRef) props.mapRef.current = m;
    return () => { m.remove(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current; if (!m) return;
    tiles.current?.remove();
    const cfg = LAYERS[props.layer];
    setTileErrors(0); setTileLoaded(false);
    const t = L.tileLayer(cfg.url, { attribution: cfg.attribution, maxZoom: cfg.maxZoom, subdomains: cfg.subdomains ?? "abc", detectRetina: false, crossOrigin: true });
    t.on("tileerror", () => setTileErrors((n) => n + 1));
    t.on("tileload", () => setTileLoaded(true));
    t.addTo(m);
    tiles.current = t;
  }, [props.layer]);

  useEffect(() => {
    const m = map.current;
    if (props.flyKey === undefined || !m) return;
    // A hidden map (display: none) has no size; animating it yields NaN coordinates, so jump instead.
    const size = m.getSize();
    if (size.x > 0 && size.y > 0) m.flyTo(ll(props.center), props.zoom, { duration: 0.8 });
    else m.setView(ll(props.center), props.zoom, { animate: false });
  }, [props.flyKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (props.visible && map.current) setTimeout(() => map.current?.invalidateSize({ pan: false }), 0);
  }, [props.visible]);

  useEffect(() => {
    const group = overlay.current; if (!group) return;
    group.clearLayers();
    for (const s of props.snapshots ?? []) {
      const p = s.place;
      const r = UNCERTAINTY_RADIUS[p.locationPrecision];
      if (props.showUncertainty && r > 0) {
        L.circle(ll(p.coordinate), { radius: r, color: categoryColor(p.category), weight: 1, opacity: 0.5, fillOpacity: 0.08, dashArray: "4 4", interactive: false }).addTo(group);
      }
      const cls = ["tm-marker", s.status === "uncertain" ? "uncertain" : "", p.isLost ? "lost" : "", props.selectedId === p.id ? "selected" : ""].join(" ");
      const icon = L.divIcon({
        className: "", iconSize: [34, 34], iconAnchor: [4, 34],
        html: `<div class="${cls}" style="--c:${categoryColor(p.category)}">${iconSVG(CATEGORY_ICON[p.category][1], 16)}</div>`,
      });
      L.marker(ll(p.coordinate), { icon, title: p.name, alt: p.name, keyboard: true, riseOnHover: true, zIndexOffset: props.selectedId === p.id ? 1000 : 0 })
        .on("click", () => handlers.current.onSelectPlace?.(p.id))
        .addTo(group);
    }
    for (const { event, coordinate } of props.events ?? []) {
      const icon = L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="tm-event">${iconSVG(EVENT_ICON[event.category][1], 14)}</div>` });
      L.marker(ll(coordinate), { icon, title: event.title, alt: event.title, keyboard: true })
        .on("click", () => handlers.current.onSelectEvent?.(event.id))
        .addTo(group);
    }
    if (props.userLocation) {
      L.marker(ll(props.userLocation), { icon: L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: '<div class="tm-me"></div>' }), interactive: false, title: "Your location" }).addTo(group);
    }
  }, [props.snapshots, props.events, props.showUncertainty, props.selectedId, props.userLocation]);

  return (
    <>
      <div ref={el} className={props.className ?? "map"} role="application" aria-label="Map" />
      {tileErrors > 3 && !tileLoaded && (
        <div className="map-note" role="status">Map tiles could not be loaded (offline or blocked). Places and events are still shown.</div>
      )}
    </>
  );
}
