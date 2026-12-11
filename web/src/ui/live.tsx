import { AlertTriangle, ExternalLink, Radio } from "lucide-react";
import { useEffect, useState } from "react";
import { WikipediaRef } from "../core/model";
import { attributionLine, CommonsImage, isFreelyLicensed, WikipediaSummary } from "../core/wikimedia";
import { useApp } from "../state/store";

export type Live<T> = { status: "off" | "loading" | "error"; value: null; error?: string } | { status: "done"; value: T };

/** Wikipedia summary + the lead image, but only when Commons confirms a free licence. */
export function useWikipedia(ref: WikipediaRef | null): { summary: Live<WikipediaSummary>; image: Live<CommonsImage | null> } {
  const { wikimedia, prefs } = useApp();
  const [summary, setSummary] = useState<Live<WikipediaSummary>>({ status: "off", value: null });
  const [image, setImage] = useState<Live<CommonsImage | null>>({ status: "off", value: null });
  const key = ref ? `${ref.language}:${ref.title}` : "";
  useEffect(() => {
    if (!ref || !prefs.loadOnlineContent) { setSummary({ status: "off", value: null }); setImage({ status: "off", value: null }); return; }
    const ctl = new AbortController();
    setSummary({ status: "loading", value: null }); setImage({ status: "loading", value: null });
    wikimedia.summary(ref, ctl.signal).then(async (s) => {
      setSummary({ status: "done", value: s });
      if (!s.leadImageFileName) { setImage({ status: "done", value: null }); return; }
      // The lead image may be a local, non-free upload on Wikipedia: Commons is asked for its licence,
      // and anything that is not on Commons or not freely licensed is not shown.
      const img = await wikimedia.imageInfo(s.leadImageFileName, 1024, ctl.signal).catch(() => null);
      setImage({ status: "done", value: img && isFreelyLicensed(img) ? img : null });
    }).catch((e: unknown) => {
      if (ctl.signal.aborted) return;
      const msg = e instanceof Error ? e.message : String(e);
      setSummary({ status: "error", value: null, error: msg }); setImage({ status: "error", value: null, error: msg });
    });
    return () => ctl.abort();
  }, [key, prefs.loadOnlineContent]); // eslint-disable-line react-hooks/exhaustive-deps
  return { summary, image };
}

export function CommonsFigure({ img, alt, className = "hero" }: { img: CommonsImage; alt: string; className?: string }) {
  return (
    <figure className={className} style={{ margin: undefined }}>
      <img src={img.thumbnailURL ?? img.imageURL} alt={alt} loading="lazy" />
      <figcaption>
        {img.descriptionPageURL ? <a href={img.descriptionPageURL} target="_blank" rel="noopener noreferrer">{attributionLine(img)}</a> : attributionLine(img)}
      </figcaption>
    </figure>
  );
}

export function WikipediaBlock({ live, articleURL }: { live: Live<WikipediaSummary>; articleURL: string }) {
  if (live.status === "off") return <p className="small muted">Online content is off. <a href={articleURL} target="_blank" rel="noopener noreferrer">Open the article</a></p>;
  if (live.status === "loading") return <div className="row gap8 muted small"><div className="spinner" />Loading Wikipedia…</div>;
  if (live.status === "error") return (
    <div className="notice error"><AlertTriangle size={18} /><div>Wikipedia could not be reached ({live.error}). The curated record above is unaffected. <a href={articleURL} target="_blank" rel="noopener noreferrer">Open the article</a></div></div>
  );
  if (live.status !== "done") return null;
  return (
    <div className="card">
      <div className="row gap4 tiny faint" style={{ marginBottom: 6 }}><Radio size={12} />Live external data · not reviewed by TIME MACHINE</div>
      <p style={{ marginBottom: 8 }}>{live.value.extract}</p>
      <a className="small row gap4" href={live.value.articleURL ?? articleURL} target="_blank" rel="noopener noreferrer">Wikipedia: {live.value.title}<ExternalLink size={13} /></a>
      <div className="tiny faint">Text under CC BY-SA 4.0</div>
    </div>
  );
}
