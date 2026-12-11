import { CalendarClock, Flag, MapPin, MessageCircleQuestion } from "lucide-react";
import { useEffect, useState } from "react";
import { ReportSheet } from "../ui/sheets";
import { assessEvent } from "../core/confidence";
import { formatDate, formatRange } from "../core/dates";
import { LOCATION_EXPLANATION } from "../core/model";
import { eventCoordinate } from "../core/query";
import { href, navigate } from "../state/router";
import { useApp } from "../state/store";
import { PlaceRow } from "../ui/common";
import { ConfidenceMeter, Empty, EvidenceBadge, Page, ProvenanceTag, Section, SourceList } from "../ui/kit";

export function EventPage({ id }: { id: string }) {
  const app = useApp();
  const event = app.eventsById.get(id);
  const [reporting, setReporting] = useState(false);
  useEffect(() => {
    if (event) app.recordVisit({ kind: "event", id: event.id, title: event.title, year: event.date.start.y });
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!event) return <Page title="Not found"><Empty title="This event is not in the records"><a href={href("timeline")}>Open the timeline</a></Empty></Page>;
  const a = assessEvent(event);
  const place = event.placeId ? app.placesById.get(event.placeId) : undefined;
  const city = app.cities.find((c) => c.id === event.cityId);
  const coordinate = eventCoordinate(event, app.placesById);
  const category = event.category[0].toUpperCase() + event.category.slice(1);

  return (
    <Page title={event.title} fallback={href("timeline")}>
      <div className="overline">{category} event{city ? ` · ${city.name}` : ""}</div>
      <h1>{event.title}</h1>
      <div className="row gap8 wrap" style={{ marginTop: 10 }}>
        <span className="tag"><CalendarClock size={13} />{event.date.end ? formatRange(event.date) : formatDate(event.date.start)}</span>
        <EvidenceBadge evidence={a.effective} /><ConfidenceMeter confidence={a.confidence} />
      </div>
      <p className="prose" style={{ marginTop: 16 }}>{event.summary}</p>
      <div className="btn-row">
        {coordinate && (
          <button className="btn primary" onClick={() => {
            if (event.cityId) app.selectCity(event.cityId, !place);
            navigate(`${href("explore")}?year=${event.date.start.y}${place ? `&place=${encodeURIComponent(place.id)}` : ""}&t=${Date.now()}`);
          }}><MapPin size={16} />Show on the map</button>
        )}
        <a className="btn" href={`${href("ask")}?q=${encodeURIComponent(`What happened: ${event.title}?`)}${event.placeId ? `&place=${encodeURIComponent(event.placeId)}` : ""}`}><MessageCircleQuestion size={16} />Ask</a>
      </div>
      {place && <Section title="Where"><ul className="list"><li><PlaceRow place={place} /></li></ul></Section>}
      {!place && coordinate && <Section title="Where"><p className="small muted">{LOCATION_EXPLANATION[event.locationPrecision]}</p></Section>}
      <Section title="How well is this known?">
        <div className="card stack">
          {a.reasons.length > 0 ? <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>{a.reasons.map((r) => <li key={r}>{r}</li>)}</ul> : <div className="small muted">Supported by the attached sources.</div>}
          <ProvenanceTag provenance={event.provenance} />
        </div>
      </Section>
      <Section title={`Sources (${event.sources.length})`}><SourceList sources={event.sources} /></Section>
      <div className="btn-row" style={{ marginTop: 24 }}><button className="btn small" onClick={() => setReporting(true)}><Flag size={14} />Report a problem</button></div>
      <ReportSheet open={reporting} onClose={() => setReporting(false)} kind="event" id={event.id} title={event.title} />
    </Page>
  );
}
