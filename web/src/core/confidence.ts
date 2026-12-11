import { HDate, precisionRank } from "./dates";
import { Confidence, Evidence, evidenceRank, EVIDENCE_NAMES, HistoricalEvent, LocationPrecision, Place, Source, SourceType, weakestEvidence } from "./model";

/**
 * Derives the strongest evidence class the sources can support, and takes the weaker of that and
 * the curator's label: tooling can downgrade a claim but never upgrade it.
 */
export function supportableClass(sources: Source[]): Evidence {
  const types = new Set<SourceType>(sources.map((s) => s.type));
  types.delete("aiGenerated");
  types.delete("userContributed");
  if (types.size === 0) return "speculative_reconstruction";
  const strong: SourceType[] = ["primary", "academic", "heritageRegister", "archaeologicalReport", "museumCollection"];
  if (strong.some((t) => types.has(t))) return "documented_fact";
  const tertiary = sources.filter((s) => s.type === "encyclopedia" || s.type === "structuredData");
  if (tertiary.length >= 2 || tertiary.some((s) => s.verification === "verified")) return "documented_fact";
  return "historical_interpretation";
}

export interface Assessment {
  declared: Evidence;
  supportable: Evidence;
  effective: Evidence;
  confidence: Confidence;
  reasons: string[];
  wasDowngraded: boolean;
}

export function assess(declared: Evidence, sources: Source[], opts: { date?: HDate; location?: LocationPrecision } = {}): Assessment {
  const reasons: string[] = [];
  const supportable = supportableClass(sources);
  const disputed = sources.some((s) => s.verification === "disputed");
  if (sources.length === 0) reasons.push("No sources attached.");
  if (disputed) reasons.push("A source was flagged as disputed during verification.");
  if (evidenceRank(supportable) > evidenceRank(declared)) reasons.push(`Sources support at most “${EVIDENCE_NAMES[supportable]}”.`);

  let effective = weakestEvidence(declared, supportable);
  if (disputed) effective = weakestEvidence(effective, "historical_interpretation");

  let confidence: Confidence = effective === "documented_fact" ? "high" : effective === "historical_interpretation" ? "medium" : "low";
  if (opts.date && (precisionRank(opts.date.precision) >= precisionRank("century") || opts.date.approx) && confidence === "high") {
    confidence = "medium";
    reasons.push("Date is only approximately known.");
  }
  if (opts.location === "uncertain") {
    confidence = "low";
    reasons.push("Location is uncertain.");
  }
  return { declared, supportable, effective, confidence, reasons, wasDowngraded: effective !== declared };
}

export const assessPlace = (p: Place) => assess(p.evidence, p.sources, { date: p.existence.start, location: p.locationPrecision });
export const assessEvent = (e: HistoricalEvent) => assess(e.evidence, e.sources, { date: e.date.start, location: e.locationPrecision });
