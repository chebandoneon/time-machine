import { Check, Copy, ExternalLink, FolderPlus, Plus } from "lucide-react";
import { useState } from "react";
import { config } from "../config";
import { Report, REPORT_REASONS, ReportReason, reportBody, reportTitle, reportURL } from "../core/report";
import { useApp } from "../state/store";
import { Sheet } from "./kit";

/** Add a place to one or more personal collections, or start a new one with it. */
export function CollectionPicker({ open, onClose, placeId, placeName }: { open: boolean; onClose: () => void; placeId: string; placeName: string }) {
  const app = useApp();
  const [name, setName] = useState("");
  const create = () => {
    if (!name.trim()) return;
    app.createCollection(name, [placeId]);
    setName("");
  };
  return (
    <Sheet open={open} onClose={onClose} title="Add to collection">
      <p className="small muted" style={{ marginTop: 0 }}>{placeName}</p>
      {app.collections.length > 0 && (
        <ul className="list" style={{ marginBottom: 16 }}>
          {app.collections.map((c) => {
            const on = c.placeIds.includes(placeId);
            return (
              <li key={c.id}>
                <button className="list-item" onClick={() => app.togglePlaceInCollection(c.id, placeId)} aria-pressed={on}>
                  <span className="cat-icon" style={{ background: on ? "var(--accent)" : "var(--bg-sunk)", color: on ? "var(--accent-ink)" : "var(--ink-3)", width: 28, height: 28 }}>{on ? <Check size={16} /> : <Plus size={16} />}</span>
                  <div className="grow"><div className="title">{c.name}</div><div className="small muted">{c.placeIds.length} {c.placeIds.length === 1 ? "place" : "places"}</div></div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form className="row gap8" onSubmit={(e) => { e.preventDefault(); create(); }}>
        <input className="input grow" value={name} onChange={(e) => setName(e.target.value)} placeholder="New collection name" aria-label="New collection name" maxLength={80} />
        <button className="btn primary" type="submit" disabled={!name.trim()}><FolderPlus size={16} />Create</button>
      </form>
      <p className="tiny faint">Collections are stored on this device. Share one as a link from Profile.</p>
    </Sheet>
  );
}

/** Report a problem with a record. Nothing is sent automatically: the user opens or copies the report. */
export function ReportSheet({ open, onClose, kind, id, title }: { open: boolean; onClose: () => void; kind: "place" | "event"; id: string; title: string }) {
  const { dataset } = useApp();
  const [reason, setReason] = useState<ReportReason>("wrong_fact");
  const [details, setDetails] = useState("");
  const [note, setNote] = useState("");
  const report: Report = { kind, id, title, reason, details, datasetVersion: dataset?.metadata.datasetVersion ?? "unknown", pageURL: window.location.href };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${reportTitle(report)}\n\n${reportBody(report)}`); setNote("Report copied. Paste it wherever you contact the maintainers."); }
    catch { setNote("Copying is not allowed here; select the text below instead."); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Report a problem">
      <p className="small muted" style={{ marginTop: 0 }}>{title}. Corrections are checked against sources before the data changes.</p>
      <label className="field"><span>What is wrong?</span>
        <select className="input" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
          {(Object.keys(REPORT_REASONS) as ReportReason[]).map((r) => <option key={r} value={r}>{REPORT_REASONS[r]}</option>)}
        </select>
      </label>
      <label className="field" style={{ marginTop: 10 }}><span>Details and, if you can, a source</span>
        <textarea className="input" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} placeholder="e.g. The consecration date is 1117, see …" />
      </label>
      <div className="btn-row" style={{ marginTop: 12 }}>
        {config.reportIssueURL && (
          <a className="btn primary" href={reportURL(config.reportIssueURL, report)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />Open report</a>
        )}
        <button className={`btn ${config.reportIssueURL ? "" : "primary"}`} onClick={copy}><Copy size={16} />Copy report</button>
      </div>
      {note && <div className="small" role="status" style={{ marginTop: 8 }}>{note}</div>}
      <p className="tiny faint" style={{ marginTop: 10 }}>
        Nothing is sent automatically.{config.reportIssueURL ? ` “Open report” opens a prefilled form at ${new URL(config.reportIssueURL).host}.` : ""}
      </p>
      <details className="small"><summary>Preview</summary><pre style={{ whiteSpace: "pre-wrap", fontSize: ".78rem" }}>{reportBody(report)}</pre></details>
    </Sheet>
  );
}
