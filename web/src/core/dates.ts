/**
 * Historical dates as **astronomical year numbers** (ISO 8601 style):
 *
 *   44 BCE → -43,  1 BCE → 0,  1 CE → 1,  2026 → 2026
 *
 * so `b - a` is always the true number of years between two dates. Conversion to BCE/CE happens
 * only in the parser and the formatter. The database stores the same integer.
 */

export type Precision = "year" | "decade" | "century" | "millennium";
export type Era = "bce" | "ce";

export interface HDate {
  /** Astronomical year (0 = 1 BCE). */
  y: number;
  precision: Precision;
  /** "c."/"circa" dates: at least ±25 years of tolerance. */
  approx: boolean;
}

const PRECISION_TOLERANCE: Record<Precision, number> = { year: 0, decade: 5, century: 50, millennium: 500 };
const PRECISION_RANK: Record<Precision, number> = { year: 0, decade: 1, century: 2, millennium: 3 };

export const precisionRank = (p: Precision) => PRECISION_RANK[p];

export function hdate(y: number, precision: Precision = "year", approx = false): HDate {
  return { y, precision, approx };
}

/** From a conventional year (always ≥ 1) and an era. 44 BCE → -43. */
export function fromEra(year: number, era: Era, precision: Precision = "year", approx = false): HDate {
  if (!Number.isInteger(year) || year < 1) throw new RangeError("Conventional years start at 1; there is no year 0");
  return hdate(era === "ce" ? year : 1 - year, precision, approx);
}

export const eraOf = (d: HDate | number): Era => ((typeof d === "number" ? d : d.y) >= 1 ? "ce" : "bce");
export const conventionalYear = (d: HDate | number) => {
  const y = typeof d === "number" ? d : d.y;
  return y >= 1 ? y : 1 - y;
};
export const tolerance = (d: HDate) => Math.max(PRECISION_TOLERANCE[d.precision], d.approx ? 25 : 0);
export const earliestPossible = (d: HDate) => d.y - tolerance(d);
export const latestPossible = (d: HDate) => d.y + tolerance(d);
export const yearsBetween = (a: HDate, b: HDate) => b.y - a.y;
export const sameDate = (a: HDate, b: HDate) => a.y === b.y && a.precision === b.precision && a.approx === b.approx;

/** The present year: the upper end of the timeline. Computed, never hard-coded. */
export const nowYear = () => new Date().getFullYear();

/** Integer division truncating toward zero, as in Swift. */
const idiv = (a: number, b: number) => Math.trunc(a / b);

// ─── Parser ──────────────────────────────────────────────────────────────────────────────────────

/**
 * Parses curator-friendly date strings. Grammar (case-insensitive):
 * `1218`, `1218 CE`, `AD 1218`, `44 BCE`, `44 BC`, `-43` (bare negative = astronomical),
 * `c. 1100`, `ca. 1100`, `circa 1100`, `~1100`, `1850s`, `4th century [BCE]`, `1st millennium BCE`,
 * `early|mid|late 4th century`. Returns null for anything else — callers must not guess.
 */
export function parseDate(raw: string): HDate | null {
  let s = raw.trim().toLowerCase();
  if (!s) return null;

  let approx = false;
  for (const prefix of ["circa ", "ca. ", "ca ", "c. ", "c.", "~"]) {
    if (s.startsWith(prefix)) {
      approx = true;
      s = s.slice(prefix.length).trim();
      break;
    }
  }

  let era: Era | null = null;
  for (const suffix of [" bce", " bc", "bce", "bc"]) {
    if (s.endsWith(suffix)) {
      era = "bce";
      s = s.slice(0, -suffix.length).trim();
      break;
    }
  }
  if (era === null) {
    for (const suffix of [" ce", " ad"]) {
      if (s.endsWith(suffix)) {
        era = "ce";
        s = s.slice(0, -suffix.length).trim();
        break;
      }
    }
  }
  if (era === null && s.startsWith("ad ")) {
    era = "ce";
    s = s.slice(3).trim();
  }

  const span = parseOrdinalSpan(s, era ?? "ce", approx);
  if (span) return span;

  if (s.endsWith("s") && /^\d+$/.test(s.slice(0, -1))) {
    const decade = Number(s.slice(0, -1));
    if (decade > 0 && decade % 10 === 0 && era !== "bce") return hdate(decade + 5, "decade", approx);
    return null;
  }

  if (!/^-?\d+$/.test(s)) return null;
  const value = Number(s);
  if (value < 0) return era === null ? hdate(value, "year", approx) : null; // sign + era is ambiguous
  if (value === 0) return era === null ? hdate(0, "year", approx) : null; // no year 0 in BCE/CE
  return fromEra(value, era ?? "ce", "year", approx);
}

function parseOrdinalSpan(s: string, era: Era, approx: boolean): HDate | null {
  let text = s;
  let third: number | null = null;
  for (const [word, index] of [["early ", 0], ["mid ", 1], ["mid-", 1], ["late ", 2]] as const) {
    if (text.startsWith(word)) {
      third = index;
      text = text.slice(word.length);
      break;
    }
  }
  let unit: number;
  let precision: Precision;
  if (text.endsWith(" century")) {
    unit = 100;
    precision = "century";
    text = text.slice(0, -" century".length);
  } else if (text.endsWith(" millennium")) {
    unit = 1000;
    precision = "millennium";
    text = text.slice(0, -" millennium".length);
  } else return null;

  const m = /^(\d+)(st|nd|rd|th)$/.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  if (n <= 0) return null;

  const [first, last] = era === "ce" ? [(n - 1) * unit + 1, n * unit] : [n * unit, (n - 1) * unit + 1];
  const startAstro = era === "ce" ? first : 1 - first;
  const endAstro = era === "ce" ? last : 1 - last;

  if (third !== null) {
    const width = endAstro - startAstro + 1;
    const mid = startAstro + idiv(width * (2 * third + 1), 6);
    return hdate(mid, unit === 100 ? "decade" : "century", true);
  }
  return hdate(startAstro + idiv(endAstro - startAstro + 1, 2), precision, approx);
}

/** Parses or throws: for trusted data files, where a bad literal is a bug. */
export function mustParse(raw: string | number): HDate {
  if (typeof raw === "number") return hdate(raw);
  const d = parseDate(raw);
  if (!d) throw new Error(`Unparseable historical date: ${raw}`);
  return d;
}

// ─── Formatter ───────────────────────────────────────────────────────────────────────────────────

/** "44 BCE", "330 CE", "1453" (CE only shown below 1000), or always explicit. */
export function formatYear(y: number, explicit = false): string {
  if (y >= 1) return explicit || y < 1000 ? `${y} CE` : `${y}`;
  return `${1 - y} BCE`;
}

export function ordinal(n: number): string {
  const tens = idiv(n, 10) % 10;
  if (tens === 1) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

function ordinalSpan(d: HDate, unit: number, noun: string): string {
  const n = idiv(conventionalYear(d) - 1, unit) + 1;
  return `${ordinal(n)} ${noun}${eraOf(d) === "bce" ? " BCE" : ""}`;
}

/** Honours precision: "c. 1100", "4th century", "1850s", "44 BCE". */
export function formatDate(d: HDate, explicit = false): string {
  if (d.precision === "century") return ordinalSpan(d, 100, "century");
  if (d.precision === "millennium") return ordinalSpan(d, 1000, "millennium");
  if (d.precision === "decade" && eraOf(d) === "ce") return `${d.approx ? "c. " : ""}${idiv(d.y, 10) * 10}s`;
  const base = formatYear(d.y, explicit);
  return d.approx ? `c. ${base}` : base;
}

/** Round-trippable representation (same grammar as the parser). */
export function machineString(d: HDate): string {
  if (d.precision === "century" || d.precision === "millennium") return formatDate(d);
  if (d.precision === "decade" && eraOf(d) === "ce") return formatDate(d);
  const core = eraOf(d) === "ce" ? `${d.y}` : `${conventionalYear(d)} BCE`;
  return d.approx ? `c. ${core}` : core;
}

// ─── Ranges ──────────────────────────────────────────────────────────────────────────────────────

/** A span of history; `end === null` means "continues to the present". */
export interface HRange {
  start: HDate;
  end: HDate | null;
}

export function range(start: HDate, end: HDate | null = null): HRange {
  if (end && end.y < start.y) return { start: end, end: start }; // normalise inversions
  return { start, end };
}

/** From the JSON form `{ start: "…", end: "…" | "present" | null }`. */
export function parseRange(raw: { start: string | number; end?: string | number | null }): HRange {
  const end = raw.end == null || (typeof raw.end === "string" && raw.end.toLowerCase() === "present") ? null : mustParse(raw.end);
  return range(mustParse(raw.start), end);
}

export const endYear = (r: HRange) => (r.end ? r.end.y : nowYear());
export const isOngoing = (r: HRange) => r.end === null;
/** Certain membership, ignoring uncertainty. */
export const contains = (r: HRange, y: number) => y >= r.start.y && y <= endYear(r);
/** Possible membership once date uncertainty is considered. */
export const possiblyContains = (r: HRange, y: number) =>
  y >= earliestPossible(r.start) && y <= (r.end ? latestPossible(r.end) : nowYear());
/** Membership that holds however the uncertain endpoints resolve. */
export const definitelyContains = (r: HRange, y: number) =>
  y >= latestPossible(r.start) && y <= (r.end ? earliestPossible(r.end) : nowYear());
export const overlaps = (a: HRange, b: HRange) => a.start.y <= endYear(b) && b.start.y <= endYear(a);

/** "1100 – 1220", "4th century – present". */
export function formatRange(r: HRange): string {
  const start = formatDate(r.start);
  if (!r.end) return `${start} – present`;
  if (sameDate(r.start, r.end)) return start;
  return `${start} – ${formatDate(r.end)}`;
}
