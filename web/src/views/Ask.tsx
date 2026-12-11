import { AlertTriangle, BookOpenCheck, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Answer, askRemote, buildContext, HistorianContext, recordsOnlyAnswer } from "../core/assistant";
import { config } from "../config";
import { href } from "../state/router";
import { useApp } from "../state/store";
import { yearLabel } from "../ui/common";
import { EvidenceBadge, Page } from "../ui/kit";

interface Turn { question: string; context: HistorianContext; answer: Answer | null; note: string | null; pending: boolean }

export function Ask({ params }: { params: URLSearchParams }) {
  const { dataset, cityId, city, year, placesById } = useApp();
  const placeId = params.get("place");
  const place = placeId ? placesById.get(placeId) : undefined;
  const [q, setQ] = useState(params.get("q") ?? "");
  const [turns, setTurns] = useState<Turn[]>([]);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns]);
  if (!dataset) return null;

  const suggestions = place
    ? [`What did ${place.name} look like in ${yearLabel(year)}?`, `Who built ${place.name}?`, `How certain is what we know about ${place.name}?`]
    : [`Who ruled ${city?.name ?? "the city"} in ${yearLabel(year)}?`, `What stood in ${city?.name ?? "the city"} in ${yearLabel(year)}?`, "Compare Zurich and Sofia around 1500"];

  const ask = async (question: string) => {
    question = question.trim();
    if (!question) return;
    setQ("");
    const context = buildContext(dataset, place?.cityId ?? cityId, year, place?.id ?? null, question);
    const idx = turns.length;
    setTurns((t) => [...t, { question, context, answer: null, note: null, pending: true }]);
    const finish = (answer: Answer, note: string | null) => setTurns((t) => t.map((x, i) => (i === idx ? { ...x, answer, note, pending: false } : x)));
    if (!config.isAIConfigured) { finish(recordsOnlyAnswer(question, context), "AI historian not configured for this deployment: showing matching records only."); return; }
    try {
      finish(await askRemote(config.askHistorianURL!, config.supabaseAnonKey!, question, context), null);
    } catch (e) {
      finish(recordsOnlyAnswer(question, context), `The AI historian is unavailable right now (${e instanceof Error ? e.message : String(e)}). Showing matching records instead.`);
    }
  };

  return (
    <Page title="Ask the historian" fallback={href("explore")}>
      <div className="card small">
        <div className="row gap8"><BookOpenCheck size={18} className="faint" />
          <div>Answers are built only from TIME MACHINE's curated records{config.isAIConfigured ? ", interpreted by an AI model that must cite them" : ""}. Each claim shows its evidence class and the records it rests on.</div></div>
        <div className="tiny faint" style={{ marginTop: 6 }}>Context: {place ? place.name : city?.name ?? "all cities"} · {yearLabel(year)}</div>
      </div>

      <div style={{ marginTop: 16 }}>
        {turns.length === 0 && (
          <div className="stack">
            <div className="overline">Try asking</div>
            {suggestions.map((s) => <button key={s} className="btn" style={{ justifyContent: "flex-start", width: "100%", textAlign: "left" }} onClick={() => ask(s)}>{s}</button>)}
          </div>
        )}
        {turns.map((t, i) => (
          <div className="qa" key={i}>
            <div className="bubble-q">{t.question}</div>
            {t.pending ? <div className="row gap8 muted answer"><div className="spinner" />Consulting the records…</div> : t.answer && <AnswerView turn={t} />}
          </div>
        ))}
        <div ref={bottom} />
      </div>

      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <textarea className="input grow" rows={1} style={{ minHeight: 44 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about a place, year or event"
          aria-label="Question" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(q); } }} />
        <button className="btn primary" type="submit" disabled={!q.trim()} aria-label="Ask"><Send size={18} /></button>
      </form>
    </Page>
  );
}

function recordLink(id: string): string | null {
  const [kind, rid] = id.split(":");
  return kind === "place" ? href("place", rid) : kind === "event" ? href("event", rid) : null;
}

function AnswerView({ turn }: { turn: Turn }) {
  const a = turn.answer!;
  const titles = new Map(turn.context.records.map((r) => [r.id, r.title]));
  return (
    <div className="answer card">
      <div className="row gap4 tiny faint" style={{ marginBottom: 8 }}>
        {a.origin === "ai_grounded" ? <><Sparkles size={12} />AI interpretation of the records{a.model ? ` · ${a.model}` : ""}</> : <><BookOpenCheck size={12} />Records only · no AI interpretation</>}
      </div>
      {turn.note && <div className="notice" style={{ marginBottom: 10 }}><AlertTriangle size={18} /><div className="small">{turn.note}</div></div>}
      {a.insufficientEvidence && <div className="notice" style={{ marginBottom: 10 }}><AlertTriangle size={18} /><div className="small"><b>The records do not answer this.</b> Nothing is made up to fill the gap.</div></div>}
      {a.summary && <p>{a.summary}</p>}
      {a.claims.map((c, i) => (
        <div className="claim" key={i}>
          <div className="row gap8 wrap" style={{ marginBottom: 4 }}><EvidenceBadge evidence={c.evidence} compact /></div>
          <div>{c.text}</div>
          {c.recordIds.length > 0 && (
            <div className="small" style={{ marginTop: 4 }}>
              {c.recordIds.map((id) => { const to = recordLink(id); const t = titles.get(id) ?? id; return to ? <a key={id} href={to} style={{ marginRight: 10 }}>{t}</a> : <span key={id} className="muted" style={{ marginRight: 10 }}>{t}</span>; })}
            </div>
          )}
          {c.recordIds.length === 0 && <div className="tiny faint">Not tied to a specific record, so shown at most as interpretation.</div>}
        </div>
      ))}
      {a.caveats.length > 0 && <ul className="small muted" style={{ paddingLeft: 18, marginBottom: 0 }}>{a.caveats.map((c, i) => <li key={i}>{c}</li>)}</ul>}
    </div>
  );
}
