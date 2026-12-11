import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { Coordinate, HistoricalEvent, UNCERTAINTY_RADIUS } from "../core/model";
import { Snapshot } from "../core/query";
import type { MapLayer } from "../state/store";
import { config } from "../config";
import { resolveLayer, tileSource } from "./layers";
import { CATEGORY_ICON, EVENT_ICON, categoryColor, iconSVG } from "./icons";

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
  /** Fly so the target sits this many pixels above the map's centre (bottom panels cover the rest). */
  flyOffsetY?: number;
  /** Tour route, drawn in order. */
  route?: Coordinate[];
  /** Tour stop numbers by place or event id. */
  stopNumbers?: Map<string, number>;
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
    const cfg = tileSource(resolveLayer(props.layer, config.cartoApiKey), config.cartoApiKey);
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
    let target = L.latLng(props.center.latitude, props.center.longitude);
    if (props.flyOffsetY && size.y > 0) target = m.unproject(m.project(target, props.zoom).add([0, props.flyOffsetY]), props.zoom);
    if (size.x > 0 && size.y > 0) m.flyTo(target, props.zoom, { duration: 0.8 });
    else m.setView(target, props.zoom, { animate: false });
  }, [props.flyKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (props.visible && map.current) setTimeout(() => map.current?.invalidateSize({ pan: false }), 0);
  }, [props.visible]);

  useEffect(() => {
    const group = overlay.current; if (!group) return;
    group.clearLayers();
    if (props.route && props.route.length > 1) {
      L.polyline(props.route.map(ll), { color: "#8f5f24", weight: 4, opacity: 0.85, dashArray: "8 8", interactive: false }).addTo(group);
    }
    for (const s of props.snapshots ?? []) {
      const p = s.place;
      const r = UNCERTAINTY_RADIUS[p.locationPrecision];
      if (props.showUncertainty && r > 0) {
        L.circle(ll(p.coordinate), { radius: r, color: categoryColor(p.category), weight: 1, opacity: 0.5, fillOpacity: 0.08, dashArray: "4 4", interactive: false }).addTo(group);
      }
      const absent = s.status === "not_yet" || s.status === "gone";
      const cls = ["tm-marker", s.status === "uncertain" ? "uncertain" : "", absent ? "absent" : "", p.isLost ? "lost" : "", props.selectedId === p.id ? "selected" : ""].join(" ");
      const n = props.stopNumbers?.get(p.id);
      const icon = L.divIcon({
        className: "", iconSize: [34, 34], iconAnchor: [4, 34],
        html: `<div class="${cls}" style="--c:${categoryColor(p.category)}">${iconSVG(CATEGORY_ICON[p.category][1], 16)}${n ? `<span class="tm-num">${n}</span>` : ""}</div>`,
      });
      L.marker(ll(p.coordinate), { icon, title: p.name, alt: p.name, keyboard: true, riseOnHover: true, zIndexOffset: props.selectedId === p.id ? 1000 : 0 })
        .on("click", () => handlers.current.onSelectPlace?.(p.id))
        .addTo(group);
    }
    for (const { event, coordinate } of props.events ?? []) {
      const n = props.stopNumbers?.get(event.id);
      const icon = L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="tm-event">${iconSVG(EVENT_ICON[event.category][1], 14)}${n ? `<span class="tm-num">${n}</span>` : ""}</div>` });
      L.marker(ll(coordinate), { icon, title: event.title, alt: event.title, keyboard: true })
        .on("click", () => handlers.current.onSelectEvent?.(event.id))
        .addTo(group);
    }
    if (props.userLocation) {
      L.marker(ll(props.userLocation), { icon: L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: '<div class="tm-me"></div>' }), interactive: false, title: "Your location" }).addTo(group);
    }
  }, [props.snapshots, props.events, props.showUncertainty, props.selectedId, props.userLocation, props.route, props.stopNumbers]);

  return (
    <>
      <div ref={el} className={props.className ?? "map"} role="application" aria-label="Map" />
      {tileErrors > 3 && !tileLoaded && (
        <div className="map-note" role="status">Map tiles could not be loaded (offline or blocked). Places and events are still shown.</div>
      )}
    </>
  );
}
