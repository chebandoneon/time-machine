import { nowYear } from "./dates";

/** Swift's `.rounded()`: halves round away from zero (JS Math.round rounds -2.5 to -2). */
export const roundHalfAway = (x: number) => Math.sign(x) * Math.round(Math.abs(x));

export interface Anchor { position: number; year: number }

/**
 * Maps a 0…1 slider position to an astronomical year on a piecewise-linear scale, so the last few
 * centuries (where most data lives) get more room than deep time while 3000 BCE stays reachable.
 */
export class TimeScale {
  readonly anchors: Anchor[];

  constructor(anchors: Anchor[]) {
    if (anchors.length < 2) throw new Error("A time scale needs at least two anchors");
    this.anchors = [...anchors].sort((a, b) => a.position - b.position);
    for (let i = 1; i < this.anchors.length; i++) {
      if (this.anchors[i - 1].year >= this.anchors[i].year) throw new Error("Anchor years must increase with position");
    }
  }

  static global(present = nowYear()): TimeScale {
    return new TimeScale([
      { position: 0, year: -2999 },   // 3000 BCE
      { position: 0.2, year: -999 },  // 1000 BCE
      { position: 0.35, year: 1 },
      { position: 0.55, year: 1000 },
      { position: 0.8, year: 1800 },
      { position: 0.92, year: 1950 },
      { position: 1, year: present },
    ]);
  }

  get minYear() { return this.anchors[0].year; }
  get maxYear() { return this.anchors[this.anchors.length - 1].year; }

  yearAt(position: number): number {
    const p = Math.min(1, Math.max(0, position));
    const i = this.anchors.findIndex((a) => a.position >= p);
    if (i === -1) return this.maxYear;
    if (i === 0) return this.anchors[0].year;
    const lo = this.anchors[i - 1], hi = this.anchors[i];
    const t = (p - lo.position) / (hi.position - lo.position);
    return roundHalfAway(lo.year + t * (hi.year - lo.year));
  }

  positionOf(year: number): number {
    const y = Math.min(this.maxYear, Math.max(this.minYear, year));
    const i = this.anchors.findIndex((a) => a.year >= y);
    if (i === -1) return 1;
    if (i === 0) return this.anchors[0].position;
    const lo = this.anchors[i - 1], hi = this.anchors[i];
    return lo.position + ((y - lo.year) / (hi.year - lo.year)) * (hi.position - lo.position);
  }

  /** Rounds to a step suited to that part of the scale so the label doesn't flicker year by year. */
  snapped(year: number): number {
    const step = year < -999 ? 50 : year < 1 ? 25 : year < 1000 ? 10 : year < 1800 ? 5 : 1;
    return Math.min(this.maxYear, Math.max(this.minYear, roundHalfAway(year / step) * step));
  }
}

/** Quick-jump stops on the city slider (from the product specification). 1000 BCE = -999. */
export function cityStops(present = nowYear()): number[] {
  return [-999, 1, 800, 1000, 1200, 1400, 1500, 1600, 1700, 1800, 1900, 1950, 2000, present];
}

/** Nearest stop; ties resolve to the earlier stop. */
export function nearestStop(year: number, stops: number[]): number | null {
  let best: number | null = null;
  for (const s of stops) {
    if (best === null || Math.abs(s - year) < Math.abs(best - year) || (Math.abs(s - year) === Math.abs(best - year) && s < best)) best = s;
  }
  return best;
}
