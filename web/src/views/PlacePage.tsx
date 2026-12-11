import { Bookmark, BookmarkCheck, CalendarClock, MapPin, MessageCircleQuestion, Share2, SplitSquareHorizontal, AlertTriangle, FolderPlus, Flag } from "lucide-react";
import { CollectionPicker, ReportSheet } from "../ui/sheets";
import { useEffect, useMemo, useState } from "react";
import { assessPlace } from "../core/confidence";
import { contains, formatDate, formatRange, formatYear } from "../core/dates";
import { CATEGORY_NAMES, EVIDENCE_NAMES, LOCATION_EXPLANATION, wikipediaArticleURL } from "../core/model";
import { activePhase, temporalStatus } from "../core/query";
import { href, navigate } from "../state/router";
import { useApp } from "../state/store";
import { EventRow, PlaceRow, yearLabel } from "../ui/common";
import { ConfidenceMeter, Empty, EvidenceBadge, Page, ProvenanceTag, Section, SourceList } from "../ui/kit";
import { CommonsFigure, useWikipedia, WikipediaBlock } from "../ui/live";
import { MapView } from "../ui/MapView";

export function PlacePage({ id }: { id: string }) {
  const app = useApp();
  const place = app.placesById.get(id);
  const { summary, image } = useWikipedia(place?.wikipedia ?? null);
  const [shareNote, setShareNote] = useState("");
  const [sheet, setSheet] = useState<"collect" | "report" | null>(null);

  useEffect(() => {
    if (place) app.recordVisit({ kind: "place", id: place.id, title: place.name, year: app.year });
  }, [place?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const events = useMemo(() => (app.dataset?.events ?? []).filter((e) => e.placeId === id).sort((a, b) => a.date.start.y - b.date.start.y), [app.dataset, id]);
  const related = useMemo(() => {
    if (!place || !app.dataset) return [];
    return app.dataset.places.filter((p) => p.id !== place.id && p.cityId === place.cityId && (p.category === place.category || p.tags.some((t) => place.tags.includes(t)))).slice(0, 5);
  }, [app.dataset, place]);

  if (!place) return <Page title="Not found"><Empty title="This place is not in the records">It may have been removed from the dataset. <a href={href("explore")}>Back to the map</a></Empty></Page>;

  const assessment = assessPlace(place);
  const year = app.year;
  const status = year === null ? null : temporalStatus(place.existence, year);
  const now = year === null ? null : activePhase(place, year);
  const saved = app.isSaved(place.id);
  const cityName = app.cityName(place.cityId);
  const articleURL = place.wikipedia ? wikipediaArticleURL(place.wikipedia) : null;
  // "Show in its time": the selected year if the place stood then, else the start of its existence.
  const itsTime = status === "present" ? year! : Math.max(place.existence.start.y, -2999);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) { await navigator.share({ title: place.name, text: `${place.name} — TIME MACHINE`, url }); return; }
      await navigator.clipboard.writeText(url);
      setShareNote("Link copied");
    } catch (e) { if ((e as DOMException)?.name !== "AbortError") setShareNote("Could not share; copy the address from the browser bar."); }
    setTimeout(() => setShareNote(""), 2500);
  };

  return (
    <Page title={place.name} fallback={href("explore")} actions={
      <>
        <button className={`icon-btn ${saved ? "active" : ""}`} onClick={() => app.toggleSaved(place)} aria-label={saved ? "Remove from saved" : "Save place"} aria-pressed={saved}>
          {saved ? <BookmarkCheck /> : <Bookmark />}
        </button>
        <button className="icon-btn" onClick={share} aria-label="Share"><Share2 /></button>
      </>
    }>
      {image.status === "done" && image.value && <CommonsFigure img={image.value} alt={place.name} />}
      {shareNote && <div className="notice" role="status" style={{ marginBottom: 12 }}>{shareNote}</div>}

      <div className="stack">
        <div>
          <div className="overline">{CATEGORY_NAMES[place.category]}{cityName ? ` · ${cityName}` : ""}</div>
          <h1>{place.name}</h1>
          {place.alternateNames.length > 0 && <div className="muted small">Also: {place.alternateNames.join(", ")}</div>}
          <div className="row gap8 wrap" style={{ marginTop: 10 }}>
            <span className="tag"><CalendarClock size={13} />{formatRange(place.existence)}</span>
            {place.isLost && <span className="tag">Lost</span>}
            <EvidenceBadge evidence={assessment.effective} />
            <ConfidenceMeter confidence={assessment.confidence} />
          </div>
        </div>

        {year !== null && (
          <div className="card">
            <div className="overline">In {formatYear(year)}</div>
            {status === "present" && <div>{now ? <><b>{now.title}.</b> {now.summary} <EvidenceBadge evidence={now.evidence} compact /></> : "Standing, with no specific phase recorded for this year."}</div>}
            {status === "uncertain" && <div>The records cannot say whether it stood in {formatYear(year)}: its dates are only approximately known.</div>}
            {status === "not_yet" && <div>Not yet built. Its recorded history begins {formatDate(place.existence.start)}.</div>}
            {status === "gone" && <div>No longer standing{place.existence.end ? ` (ended ${formatDate(place.existence.end)})` : ""}.</div>}
          </div>
        )}

        <div className="btn-row">
          <button className="btn primary" onClick={() => navigate(`${href("explore")}?place=${encodeURIComponent(place.id)}&year=${itsTime}&t=${Date.now()}`)}><MapPin size={16} />Show in its time</button>
          <a className="btn" href={`${href("ask")}?place=${encodeURIComponent(place.id)}`}><MessageCircleQuestion size={16} />Ask</a>
          <a className="btn" href={`${href("compare")}?place=${encodeURIComponent(place.id)}`}><SplitSquareHorizontal size={16} />Compare</a>
          <button className="btn" onClick={() => setSheet("collect")}><FolderPlus size={16} />Collect{app.collections.some((c) => c.placeIds.includes(place.id)) ? "ed" : ""}</button>
        </div>

        <p className="prose" style={{ marginTop: 20 }}>{place.summary}</p>
      </div>

      <Section title="Why it matters"><p>{place.significance}</p></Section>
      {place.architecture && <Section title="Architecture"><p>{place.architecture}</p></Section>}

      {place.phases.length > 0 && (
        <Section title="How it changed">
          <ol className="phases">
            {place.phases.map((ph, i) => (
              <li key={i} className={year !== null && contains(ph.range, year) ? "now" : ""}>
                <div className="small faint">{formatRange(ph.range)}</div>
                <div className="row gap8 wrap"><b>{ph.title}</b><EvidenceBadge evidence={ph.evidence} compact /></div>
                <div className="muted">{ph.summary}</div>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {place.people.length > 0 && (
        <Section title="People">
          <ul className="list">
            {place.people.map((p, i) => (
              <li key={i} className="list-item" style={{ cursor: "default" }}>
                <div className="grow"><div className="title">{p.name}</div><div className="small muted">{p.role}</div></div>
                <EvidenceBadge evidence={p.evidence} compact />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {events.length > 0 && <Section title="Events here"><ul className="list">{events.map((e) => <li key={e.id}><EventRow event={e} /></li>)}</ul></Section>}

      <Section title="Location">
        <MapView className="minimap" center={place.coordinate} zoom={15} layer={app.prefs.mapLayer} interactive={false} visible
          snapshots={[{ place, status: "present", phase: null }]} showUncertainty />
        <p className="small muted" style={{ marginTop: 8 }}>{LOCATION_EXPLANATION[place.locationPrecision]}</p>
        <div className="tiny faint">{place.coordinate.latitude.toFixed(5)}, {place.coordinate.longitude.toFixed(5)}</div>
      </Section>

      <Section title="How well is this known?">
        <div className="card stack">
          <div className="row gap8 wrap"><EvidenceBadge evidence={assessment.effective} /><ConfidenceMeter confidence={assessment.confidence} /></div>
          {assessment.wasDowngraded && (
            <div className="notice"><AlertTriangle size={18} /><div>Curators classified this as “{EVIDENCE_NAMES[assessment.declared]}”, but it is shown as “{EVIDENCE_NAMES[assessment.effective]}” because the attached sources cannot support more.</div></div>
          )}
          {assessment.reasons.length > 0 && <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>{assessment.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
          <ProvenanceTag provenance={place.provenance} />
        </div>
      </Section>

      {articleURL && <Section title="From Wikipedia"><WikipediaBlock live={summary} articleURL={articleURL} /></Section>}

      <Section title={`Sources (${place.sources.length})`}><SourceList sources={place.sources} /></Section>

      {related.length > 0 && <Section title="Related places"><ul className="list">{related.map((p) => <li key={p.id}><PlaceRow place={p} /></li>)}</ul></Section>}
      <div className="btn-row" style={{ marginTop: 24 }}>
        <button className="btn small" onClick={() => setSheet("report")}><Flag size={14} />Report a problem</button>
      </div>
      <p className="tiny faint" style={{ marginTop: 12 }}>Year on the map: {yearLabel(year)}. Record id: {place.id}</p>
      <CollectionPicker open={sheet === "collect"} onClose={() => setSheet(null)} placeId={place.id} placeName={place.name} />
      <ReportSheet open={sheet === "report"} onClose={() => setSheet(null)} kind="place" id={place.id} title={place.name} />
    </Page>
  );
}
