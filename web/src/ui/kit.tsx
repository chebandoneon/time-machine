import { ReactNode, useEffect } from "react";
import { BadgeCheck, ChevronLeft, ScrollText, Wand, X, Archive, Radio } from "lucide-react";
import { Confidence, Evidence, EVIDENCE_NAMES, EVIDENCE_SHORT, Provenance, PROVENANCE_NAMES, Source, SOURCE_TYPE_NAMES } from "../core/model";
import { goBack } from "../state/router";

const EVIDENCE_ICON = { documented_fact: BadgeCheck, historical_interpretation: ScrollText, speculative_reconstruction: Wand };

/** "Documented" / "Interpretation" / "Speculative". Never omitted next to a historical claim. */
export function EvidenceBadge({ evidence, compact = false }: { evidence: Evidence; compact?: boolean }) {
  const Icon = EVIDENCE_ICON[evidence];
  return (
    <span className={`badge ev-${evidence}`} title={EVIDENCE_NAMES[evidence]} aria-label={`Evidence: ${EVIDENCE_NAMES[evidence]}`}>
      <Icon size={13} aria-hidden />{compact ? EVIDENCE_SHORT[evidence] : EVIDENCE_NAMES[evidence]}
    </span>
  );
}

export function ConfidenceMeter({ confidence }: { confidence: Confidence }) {
  const filled = confidence === "high" ? 3 : confidence === "medium" ? 2 : 1;
  return (
    <span className="confidence" aria-label={`${confidence} confidence`}>
      {[0, 1, 2].map((i) => <i key={i} className={i < filled ? "on" : ""} />)}
      <span>{confidence[0].toUpperCase() + confidence.slice(1)} confidence</span>
    </span>
  );
}

export function ProvenanceTag({ provenance }: { provenance: Provenance }) {
  const Icon = provenance === "live_external" ? Radio : Archive;
  return <span className="muted small row gap4"><Icon size={13} aria-hidden />{PROVENANCE_NAMES[provenance]}</span>;
}

export function SourceList({ sources }: { sources: Source[] }) {
  return (
    <ol className="sources">
      {sources.map((s, i) => (
        <li key={i}>
          {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a> : <span>{s.name}</span>}
          <div className="muted small">
            {[SOURCE_TYPE_NAMES[s.type], s.licence,
              s.verification === "verified" ? `checked ${s.accessedOn ?? ""}` : s.verification === "disputed" ? "flagged for review" : "not yet machine-checked",
            ].filter(Boolean).join(" · ")}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2 className="overline">{title}</h2>
      {children}
    </section>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

/** Full-screen page with a back button, used for details (place, event, collection…). */
export function Page({ title, children, actions, fallback }: { title: string; children: ReactNode; actions?: ReactNode; fallback?: string }) {
  useEffect(() => { window.scrollTo(0, 0); }, [title]);
  return (
    <div className="page">
      <header className="page-header">
        <button className="icon-btn" onClick={() => goBack(fallback)} aria-label="Back"><ChevronLeft /></button>
        <h1 className="page-title">{title}</h1>
        <div className="row gap4">{actions}</div>
      </header>
      <main className="page-body">{children}</main>
    </div>
  );
}

/** Bottom sheet for search, filters and nearby results. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-header">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X /></button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <h3>{title}</h3>
      {children && <div className="muted">{children}</div>}
    </div>
  );
}
