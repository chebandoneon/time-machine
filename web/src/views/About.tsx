import { AI_IMAGE_DISCLAIMER, EVIDENCE_NAMES } from "../core/model";
import { config } from "../config";
import { href } from "../state/router";
import { useApp } from "../state/store";
import { EvidenceBadge, Page, Section } from "../ui/kit";
import { LAYERS } from "../ui/MapView";

export function About() {
  const { dataset } = useApp();
  return (
    <Page title="About the data" fallback={href("profile")}>
      <h1>About TIME MACHINE</h1>
      <p className="prose" style={{ marginTop: 12 }}>An explorer for how places changed through history. Every record says how well it is known, cites its sources, and never fills gaps with invented facts or borders.</p>

      <Section title="Evidence classes">
        <div className="stack">
          <div><EvidenceBadge evidence="documented_fact" /> <span className="small">Supported by primary sources, scholarship, heritage registers, archaeological reports or museum collections — or by at least two independent reference works.</span></div>
          <div><EvidenceBadge evidence="historical_interpretation" /> <span className="small">A reasonable reading of incomplete evidence that historians broadly accept, including traditional dates and attributions.</span></div>
          <div><EvidenceBadge evidence="speculative_reconstruction" /> <span className="small">An informed reconstruction where direct evidence is thin. Shown with a dashed outline.</span></div>
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>The app re-checks every curator label against the attached sources and can only lower it: a record whose sources cannot support “{EVIDENCE_NAMES.documented_fact}” is shown as interpretation.</p>
      </Section>

      <Section title="This dataset">
        <p className="small">{dataset?.metadata.description}</p>
        <ul className="small muted" style={{ paddingLeft: 18 }}>{dataset?.metadata.curationNotes.map((n) => <li key={n}>{n}</li>)}</ul>
        <p className="small"><b>Status: demonstration data.</b> Version {dataset?.metadata.datasetVersion}. Records are hand-curated from public reference works; source links have not yet been machine-verified, which is shown on every source as “not yet machine-checked”.</p>
      </Section>

      <Section title="Live data">
        <p className="small">Wikipedia summaries, Wikimedia Commons images and Wikidata “nearby” results are fetched live when online content is enabled, and are labelled “Live external data”. Only Commons images under public-domain, CC0, CC BY or CC BY-SA licences are displayed, always with author and licence.</p>
      </Section>

      <Section title="AI">
        <p className="small">The historian assistant {config.isAIConfigured ? "sends your question and the retrieved records to a server-side function, which asks an AI model to answer only from those records and cite them." : "is not configured on this deployment; it shows the matching records verbatim instead."} Claims without a citation are capped at “interpretation”, and when the records cannot answer, it says so.</p>
        <p className="small">This version generates no images. Any AI imagery added later must carry the caption: “{AI_IMAGE_DISCLAIMER}”</p>
      </Section>

      <Section title="Maps">
        <ul className="small" style={{ paddingLeft: 18 }}>{Object.values(LAYERS).map((l) => <li key={l.name}><b>{l.name}</b>: <span dangerouslySetInnerHTML={{ __html: l.attribution }} /></li>)}</ul>
        <p className="small muted">All base maps are modern. Historical borders are not drawn.</p>
      </Section>

      <Section title="Open source">
        <p className="small">Built with React, Leaflet and lucide icons. Text from Wikipedia is CC BY-SA 4.0.</p>
      </Section>
    </Page>
  );
}
