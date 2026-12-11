import { ArrowDown, ArrowUp, Download, Footprints, Pencil, Share2, Trash2, X } from "lucide-react";
import { useState } from "react";
import { absoluteURL, parseSharedCollection, sharedCollectionHash } from "../core/links";
import { href, navigate } from "../state/router";
import { useApp } from "../state/store";
import { PlaceRow } from "../ui/common";
import { Empty, Page } from "../ui/kit";

const tourLink = (ref: string) => `${href("explore")}?tour=${encodeURIComponent(ref)}&t=${Date.now()}`;

export function MyCollectionPage({ id }: { id: string }) {
  const app = useApp();
  const col = app.collections.find((c) => c.id === id);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(col?.name ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [note, setNote] = useState("");
  if (!col) return <Page title="Not found" fallback={href("profile")}><Empty title="This collection is not on this device">It may have been deleted. <a href={href("profile")}>Your collections</a></Empty></Page>;

  const places = col.placeIds.map((pid) => ({ pid, place: app.placesById.get(pid) }));
  const share = async () => {
    const url = absoluteURL(sharedCollectionHash(col.name, col.placeIds));
    try {
      if (navigator.share) { await navigator.share({ title: col.name, url }); return; }
      await navigator.clipboard.writeText(url); setNote("Link copied. Anyone with it can view and save a copy.");
    } catch (e) { if ((e as DOMException)?.name !== "AbortError") setNote("Could not share from this browser."); }
  };

  return (
    <Page title={col.name} fallback={href("profile")}>
      {editing ? (
        <form className="row gap8" onSubmit={(e) => { e.preventDefault(); app.renameCollection(col.id, name); setEditing(false); }}>
          <input className="input grow" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Collection name" autoFocus />
          <button className="btn primary" type="submit" disabled={!name.trim()}>Save</button>
          <button className="icon-btn" type="button" onClick={() => { setEditing(false); setName(col.name); }} aria-label="Cancel"><X size={18} /></button>
        </form>
      ) : (
        <div className="row gap8"><h1 className="grow">{col.name}</h1><button className="icon-btn" onClick={() => { setName(col.name); setEditing(true); }} aria-label="Rename"><Pencil size={18} /></button></div>
      )}
      <p className="muted small">{col.placeIds.length} {col.placeIds.length === 1 ? "place" : "places"} · on this device</p>
      <div className="btn-row" style={{ marginTop: 8 }}>
        <button className="btn primary" disabled={col.placeIds.length === 0} onClick={() => navigate(tourLink(`mine:${col.id}`))}><Footprints size={16} />Tour on the map</button>
        <button className="btn" disabled={col.placeIds.length === 0} onClick={share}><Share2 size={16} />Share link</button>
      </div>
      {note && <div className="notice" role="status" style={{ marginTop: 10 }}>{note}</div>}

      {col.placeIds.length === 0 ? (
        <Empty title="No places yet">Open a place and tap “Collect” to add it here.</Empty>
      ) : (
        <ol className="list" style={{ marginTop: 16 }}>
          {places.map(({ pid, place }, i) => (
            <li key={pid} className="row">
              <span className="faint small" style={{ width: 22, textAlign: "right", flex: "none" }}>{i + 1}</span>
              <div className="grow" style={{ minWidth: 0 }}>{place ? <PlaceRow place={place} badge={false} detail={app.cityName(place.cityId) ?? undefined} /> : <div className="list-item faint">A record that is no longer in the dataset ({pid})</div>}</div>
              <div className="row" style={{ flex: "none", paddingRight: 4 }}>
                <button className="icon-btn" style={{ width: 34 }} disabled={i === 0} onClick={() => app.movePlaceInCollection(col.id, pid, -1)} aria-label={`Move ${place?.name ?? pid} up`}><ArrowUp size={16} /></button>
                <button className="icon-btn" style={{ width: 34 }} disabled={i === places.length - 1} onClick={() => app.movePlaceInCollection(col.id, pid, 1)} aria-label={`Move ${place?.name ?? pid} down`}><ArrowDown size={16} /></button>
                <button className="icon-btn" style={{ width: 34 }} onClick={() => app.togglePlaceInCollection(col.id, pid)} aria-label={`Remove ${place?.name ?? pid}`}><X size={16} /></button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <div className="btn-row" style={{ marginTop: 24 }}>
        <button className="btn small danger" onClick={() => { if (confirmDelete) { app.deleteCollection(col.id); navigate(href("profile"), true); } else setConfirmDelete(true); }}>
          <Trash2 size={14} />{confirmDelete ? "Tap again to delete this collection" : "Delete collection"}
        </button>
      </div>
    </Page>
  );
}

/** A collection someone shared as a link: view it, then save a copy on this device. */
export function SharedCollectionPage({ params }: { params: URLSearchParams }) {
  const app = useApp();
  const { name, placeIds } = parseSharedCollection(params);
  const found = placeIds.map((id) => app.placesById.get(id)).filter((p) => p !== undefined);
  const missing = placeIds.length - found.length;
  const title = name || "Shared collection";
  return (
    <Page title={title} fallback={href("discover")}>
      <div className="overline">Shared with you</div>
      <h1>{title}</h1>
      <p className="muted small">{found.length} {found.length === 1 ? "place" : "places"}{missing ? ` · ${missing} not found in this version of the data` : ""}</p>
      {found.length === 0 ? <Empty title="No places in this link">The link may be incomplete or from a different version of the app.</Empty> : (
        <>
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button className="btn primary" onClick={() => { const id = app.createCollection(title, found.map((p) => p.id)); navigate(href("my", id), true); }}><Download size={16} />Save to my collections</button>
          </div>
          <ol className="list" style={{ marginTop: 16 }}>{found.map((p) => <li key={p.id}><PlaceRow place={p} cityName={app.cityName(p.cityId)} /></li>)}</ol>
        </>
      )}
      <p className="tiny faint" style={{ marginTop: 16 }}>Shared collections contain only record ids from this app's curated data; the person who shared it wrote the name.</p>
    </Page>
  );
}

export { tourLink };
