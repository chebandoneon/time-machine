/** A report about a record, as text the user sends through a channel they choose. Nothing is sent automatically. */
export const REPORT_REASONS = {
  wrong_date: "Wrong or imprecise date",
  wrong_location: "Wrong location on the map",
  wrong_fact: "A statement is wrong or unsupported",
  evidence_label: "Evidence label seems too strong or too weak",
  broken_source: "A source link is broken or does not support it",
  other: "Something else",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export interface Report { kind: "place" | "event"; id: string; title: string; reason: ReportReason; details: string; datasetVersion: string; pageURL: string }

export function reportTitle(r: Report): string {
  return `[${r.kind}:${r.id}] ${REPORT_REASONS[r.reason]}`;
}

export function reportBody(r: Report): string {
  return [
    `Record: ${r.title} (${r.kind}:${r.id})`,
    `Problem: ${REPORT_REASONS[r.reason]}`,
    `Dataset: ${r.datasetVersion}`,
    `Page: ${r.pageURL}`,
    "",
    r.details.trim() || "(no details given)",
    "",
    "If you know a better source, please add its link.",
  ].join("\n");
}

/** A GitHub "new issue" URL (or any URL that accepts ?title=&body=) prefilled with the report. */
export function reportURL(base: string, r: Report): string {
  const u = new URL(base);
  u.searchParams.set("title", reportTitle(r));
  u.searchParams.set("body", reportBody(r));
  return u.toString();
}
