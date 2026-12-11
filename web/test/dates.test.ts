import { describe, expect, it } from "vitest";
import {
  contains, conventionalYear, definitelyContains, eraOf, formatDate, formatRange, formatYear, fromEra, hdate, isOngoing,
  machineString, ordinal, parseDate, parseRange, possiblyContains, range, sameDate, tolerance, yearsBetween,
} from "../src/core/dates";

const p = (s: string) => parseDate(s)!;

describe("historical dates", () => {
  it("converts BCE with no year zero", () => {
    expect(fromEra(1, "bce").y).toBe(0);
    expect(fromEra(44, "bce").y).toBe(-43);
    expect(fromEra(1, "ce").y).toBe(1);
    expect(conventionalYear(hdate(0))).toBe(1);
    expect(eraOf(hdate(0))).toBe("bce");
    expect(conventionalYear(hdate(-43))).toBe(44);
    expect(() => fromEra(0, "bce")).toThrow();
  });

  it("counts years across the era boundary", () => {
    expect(yearsBetween(fromEra(44, "bce"), fromEra(14, "ce"))).toBe(57);
    expect(yearsBetween(fromEra(1, "bce"), fromEra(1, "ce"))).toBe(1);
  });

  it("orders dates", () => {
    const ys = ["1453", "44 BCE", "c. 657 BCE", "330", "1 BCE", "1"].map(p).sort((a, b) => a.y - b.y).map((d) => d.y);
    expect(ys).toEqual([-656, -43, 0, 1, 330, 1453]);
  });

  it("parses plain and era forms", () => {
    expect(p("1218").y).toBe(1218);
    expect(p("1218 CE").y).toBe(1218);
    expect(p("AD 800").y).toBe(800);
    expect(p("800 AD").y).toBe(800);
    expect(p("44 BC").y).toBe(-43);
    expect(p("  44 bce ").y).toBe(-43);
    expect(p("-43").y).toBe(-43);
    expect(p("0").y).toBe(0);
  });

  it("rejects ambiguous or invalid input", () => {
    for (const bad of ["", "Middle Ages", "0 BCE", "-44 BCE", "12x", "0th century", "1850s BCE"]) expect(parseDate(bad), bad).toBeNull();
  });

  it("parses approximations", () => {
    const d = p("c. 1100");
    expect(d.y).toBe(1100);
    expect(d.approx).toBe(true);
    expect(tolerance(d)).toBe(25);
    expect(p("circa 657 BCE").y).toBe(-656);
    expect(p("~300").approx).toBe(true);
  });

  it("parses centuries and millennia", () => {
    const c4 = p("4th century");
    expect(c4.precision).toBe("century");
    expect(c4.y).toBeGreaterThanOrEqual(301); expect(c4.y).toBeLessThanOrEqual(400);
    const c1bce = p("1st century BCE"); expect(c1bce.y).toBeGreaterThanOrEqual(-99); expect(c1bce.y).toBeLessThanOrEqual(0);
    const c7bce = p("7th century BCE"); expect(c7bce.y).toBeGreaterThanOrEqual(-699); expect(c7bce.y).toBeLessThanOrEqual(-600);
    const m1 = p("1st millennium BCE"); expect(m1.precision).toBe("millennium"); expect(m1.y).toBeGreaterThanOrEqual(-999); expect(m1.y).toBeLessThanOrEqual(0);
    const late15 = p("late 15th century"); expect(late15.y).toBeGreaterThanOrEqual(1467); expect(late15.y).toBeLessThanOrEqual(1500);
    const early4 = p("early 4th century"); expect(early4.y).toBeGreaterThanOrEqual(301); expect(early4.y).toBeLessThanOrEqual(334);
    expect(p("1850s").precision).toBe("decade");
    expect(p("1850s").y).toBe(1855);
  });

  it("formats", () => {
    expect(formatYear(-43)).toBe("44 BCE");
    expect(formatYear(0)).toBe("1 BCE");
    expect(formatYear(330)).toBe("330 CE");
    expect(formatYear(1453)).toBe("1453");
    expect(formatYear(1453, true)).toBe("1453 CE");
    expect(formatDate(p("c. 1100"))).toBe("c. 1100");
    expect(formatDate(p("4th century"))).toBe("4th century");
    expect(formatDate(p("1st century BCE"))).toBe("1st century BCE");
    expect(formatDate(p("21st century"))).toBe("21st century");
    expect(ordinal(11)).toBe("11th"); expect(ordinal(12)).toBe("12th"); expect(ordinal(22)).toBe("22nd"); expect(ordinal(113)).toBe("113th");
    expect(formatRange(parseRange({ start: "1100", end: "present" }))).toBe("1100 – present");
    expect(formatRange(parseRange({ start: "1453", end: "1453" }))).toBe("1453");
  });

  it("round-trips through the machine format", () => {
    for (const lit of ["44 BCE", "c. 657 BCE", "1218", "4th century", "1st century BCE", "c. 1100", "1850s", "1 BCE"]) {
      expect(sameDate(p(machineString(p(lit))), p(lit)), lit).toBe(true);
    }
  });

  it("handles range membership with uncertainty", () => {
    const exact = parseRange({ start: "532", end: "537" });
    expect(contains(exact, 535)).toBe(true);
    expect(contains(exact, 531)).toBe(false);
    expect(definitelyContains(exact, 532)).toBe(true);
    const fuzzy = parseRange({ start: "c. 1100", end: "present" });
    expect(possiblyContains(fuzzy, 1080)).toBe(true);
    expect(definitelyContains(fuzzy, 1080)).toBe(false);
    expect(definitelyContains(fuzzy, 1200)).toBe(true);
    expect(isOngoing(fuzzy)).toBe(true);
    expect(range(hdate(10), hdate(5)).start.y).toBe(5);
    expect(parseRange({ start: "212", end: "537" }).end!.y).toBe(537);
    expect(parseRange({ start: "c. 72", end: null }).end).toBeNull();
  });
});
