#!/usr/bin/env python3
"""Generates supabase/seed.sql from the bundled seed JSON, so the app's offline data and the
backend never drift apart. Date literals are parsed with the same grammar and the same
astronomical-year rules as the Swift HistoricalDateParser (checked by tools/test_date_parity.sh).

Usage: python3 tools/generate_seed_sql.py [--out supabase/seed.sql] [--dump-dates]
"""
import argparse
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SEED_DIR = os.path.join(ROOT, "Packages", "TimeMachineKit", "Sources", "TimeMachineKit", "Resources", "Seed")
FILES = ["global", "zurich", "sofia", "rome", "istanbul"]


def parse_date(raw):
    """Returns (astronomical_year, precision, approximate) or raises ValueError.
    Mirrors Sources/TimeMachineKit/Dates/HistoricalDateParser.swift."""
    s = raw.strip().lower()
    if not s:
        raise ValueError("empty date")
    approx = False
    for prefix in ["circa ", "ca. ", "ca ", "c. ", "c.", "~"]:
        if s.startswith(prefix):
            approx = True
            s = s[len(prefix):].strip()
            break
    era = None
    for suffix in [" bce", " bc", "bce", "bc"]:
        if s.endswith(suffix):
            era = "bce"
            s = s[: -len(suffix)].strip()
            break
    if era is None:
        for suffix in [" ce", " ad"]:
            if s.endswith(suffix):
                era = "ce"
                s = s[: -len(suffix)].strip()
                break
    if era is None and s.startswith("ad "):
        era = "ce"
        s = s[3:].strip()

    m = re.fullmatch(r"(early |mid |mid-|late )?(\d+)(st|nd|rd|th) (century|millennium)", s)
    if m:
        third = {None: None, "early ": 0, "mid ": 1, "mid-": 1, "late ": 2}[m.group(1)]
        n = int(m.group(2))
        if n <= 0:
            raise ValueError(raw)
        unit = 100 if m.group(4) == "century" else 1000
        precision = "century" if unit == 100 else "millennium"
        if (era or "ce") == "ce":
            first, last = (n - 1) * unit + 1, n * unit
            start, end = first, last
        else:
            first, last = n * unit, (n - 1) * unit + 1
            start, end = 1 - first, 1 - last
        if third is not None:
            span = end - start + 1
            mid = start + span * (2 * third + 1) // 6  # span > 0, so floor == Swift's truncation
            return mid, ("decade" if unit == 100 else "century"), True
        return start + (end - start + 1) // 2, precision, approx

    m = re.fullmatch(r"(\d+)s", s)
    if m and era != "bce":
        decade = int(m.group(1))
        if decade > 0 and decade % 10 == 0:
            return decade + 5, "decade", approx

    if not re.fullmatch(r"-?\d+", s):
        raise ValueError(f"unparseable date: {raw!r}")
    value = int(s)
    if value < 0:
        if era is not None:
            raise ValueError(raw)
        return value, "year", approx
    if value == 0:
        if era is not None:
            raise ValueError(raw)
        return 0, "year", approx
    return (value if (era or "ce") == "ce" else 1 - value), "year", approx


def q(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("'", "''") + "'"


def arr(values, cast="text"):
    if not values:
        return f"'{{}}'::{cast}[]"
    return "array[" + ", ".join(q(v) for v in values) + f"]::{cast}[]"


def point(c):
    return f"st_setsrid(st_makepoint({c['longitude']}, {c['latitude']}), 4326)::geography" if c else "null"


def date_cols(rng):
    s = parse_date(rng["start"])
    end = rng.get("end")
    e = None if end in (None, "present") else parse_date(end)
    return [s[0], s[1], s[2], e[0] if e else None, e[1] if e else None, e[2] if e else False]


DATE_COLS = "start_year, start_precision, start_approx, end_year, end_precision, end_approx"


def date_values(rng):
    y, p, a, ey, ep, ea = date_cols(rng)
    return f"{q(y)}, {q(p)}, {q(a)}, {q(ey)}, {q(ep)}, {q(ea)}"


def sources_sql(entity_type, entity_id, sources):
    out = []
    for i, s in enumerate(sources):
        out.append(
            "insert into historical_sources (entity_type, entity_id, position, source_name, source_url, source_type, licence, "
            "attribution, published_on, accessed_on, verification) values "
            f"({q(entity_type)}, {q(entity_id)}, {i}, {q(s['name'])}, {q(s.get('url'))}, {q(s['type'])}, {q(s.get('licence'))}, "
            f"{q(s.get('attribution'))}, {q(s.get('publishedOn'))}, {q(s.get('accessedOn'))}, {q(s.get('verification', 'unverified'))});")
    return out


def load():
    parts = [json.load(open(os.path.join(SEED_DIR, f + ".json"), encoding="utf-8")) for f in FILES]
    merged = {k: [] for k in ["cities", "places", "events", "periods", "civilizations", "collections"]}
    for p in parts:
        for k in merged:
            merged[k].extend(p[k])
    return parts[0]["metadata"], merged


def generate():
    meta, d = load()
    out = [f"-- Generated by tools/generate_seed_sql.py from dataset {meta['datasetVersion']} ({meta['provenance']}). Do not edit.",
           "begin;"]
    for p in d["periods"]:
        out.append(f"insert into historical_periods (id, name, {DATE_COLS}, region, description) values "
                   f"({q(p['id'])}, {q(p['name'])}, {date_values(p['range'])}, {q(p['region'])}, {q(p['summary'])});")
    for c in d["civilizations"]:
        out.append(f"insert into civilizations (id, name, description, {DATE_COLS}, regions, geographical_extent, capital_name, capital, evidence) values "
                   f"({q(c['id'])}, {q(c['name'])}, {q(c['summary'])}, {date_values(c['range'])}, {arr(c['regions'])}, "
                   f"{q(c['geographicalExtent'])}, {q(c.get('capitalName'))}, {point(c.get('capital'))}, {q(c['evidence'])});")
        out += sources_sql("civilization", c["id"], c["sources"])
    for c in d["cities"]:
        out.append("insert into cities (id, name, country, location, view_span_m, summary, historical_names) values "
                   f"({q(c['id'])}, {q(c['name'])}, {q(c['country'])}, {point(c['coordinate'])}, {c['viewSpanMeters']}, "
                   f"{q(c['summary'])}, {q(json.dumps(c['historicalNames'], ensure_ascii=False))}::jsonb);")
        for pc in c["politicalControl"]:
            out.append(f"insert into political_control (city_id, polity, civilization_id, {DATE_COLS}, note, evidence) values "
                       f"({q(c['id'])}, {q(pc['polity'])}, {q(pc.get('civilizationId'))}, {date_values(pc['range'])}, {q(pc.get('note'))}, {q(pc['evidence'])});")
        out += sources_sql("city", c["id"], c["sources"])
    for p in d["places"]:
        wiki = p.get("wikipedia") or {}
        out.append(
            f"insert into historical_places (id, name, alternate_names, description, historical_significance, architecture, city_id, "
            f"category, secondary_categories, location, location_precision, {DATE_COLS}, confidence_level, evidence, wikipedia_lang, "
            f"wikipedia_title, wikidata_id, is_lost, provenance, tags) values "
            f"({q(p['id'])}, {q(p['name'])}, {arr(p.get('alternateNames', []))}, {q(p['summary'])}, {q(p['significance'])}, "
            f"{q(p.get('architecture'))}, {q(p.get('cityId'))}, {q(p['category'])}, {arr(p.get('secondaryCategories', []), 'place_category')}, "
            f"{point(p['coordinate'])}, {q(p['locationPrecision'])}, {date_values(p['existence'])}, {q(p['confidence'])}, {q(p['evidence'])}, "
            f"{q(wiki.get('language'))}, {q(wiki.get('title'))}, {q(p.get('wikidataId'))}, {q(p.get('isLost', False))}, "
            f"{q(p.get('provenance', 'curated_seed'))}, {arr(p.get('tags', []))});")
        for i, ph in enumerate(p.get("phases", [])):
            out.append(f"insert into place_phases (place_id, position, title, kind, {DATE_COLS}, summary, evidence) values "
                       f"({q(p['id'])}, {i}, {q(ph['title'])}, {q(ph['kind'])}, {date_values(ph['range'])}, {q(ph['summary'])}, {q(ph['evidence'])});")
        for person in p.get("people", []):
            out.append("insert into associated_people (place_id, name, role, evidence) values "
                       f"({q(p['id'])}, {q(person['name'])}, {q(person['role'])}, {q(person['evidence'])});")
        out += sources_sql("place", p["id"], p["sources"])
    for e in d["events"]:
        out.append(
            f"insert into historical_events (id, title, description, {DATE_COLS}, city_id, location_id, location, location_precision, "
            f"event_category, evidence, confidence_level, provenance) values "
            f"({q(e['id'])}, {q(e['title'])}, {q(e['summary'])}, {date_values(e['date'])}, {q(e.get('cityId'))}, {q(e.get('placeId'))}, "
            f"{point(e.get('coordinate'))}, {q(e.get('locationPrecision', 'area'))}, {q(e['category'])}, {q(e['evidence'])}, "
            f"{q(e['confidence'])}, {q(e.get('provenance', 'curated_seed'))});")
        out += sources_sql("event", e["id"], e["sources"])
    for col in d["collections"]:
        out.append("insert into editorial_collections (id, title, subtitle, theme) values "
                   f"({q(col['id'])}, {q(col['title'])}, {q(col['subtitle'])}, {q(col['theme'])});")
        for i, item in enumerate(col["items"]):
            out.append("insert into editorial_collection_items (collection_id, position, item_kind, item_id, note) values "
                       f"({q(col['id'])}, {i}, {q(item['kind'])}, {q(item['id'])}, {q(item.get('note'))});")
    out.append("commit;")
    return "\n".join(out) + "\n"


def dump_dates():
    """Prints `literal<TAB>astronomical<TAB>precision<TAB>approx` for every date literal (parity test)."""
    _, d = load()
    literals = set()
    def rng(r):
        literals.add(r["start"])
        if r.get("end") not in (None, "present"):
            literals.add(r["end"])
    for k in ["periods", "civilizations"]:
        for x in d[k]:
            rng(x["range"])
    for c in d["cities"]:
        for pc in c["politicalControl"]:
            rng(pc["range"])
        for n in c["historicalNames"]:
            rng(n["range"])
    for p in d["places"]:
        rng(p["existence"])
        for ph in p["phases"]:
            rng(ph["range"])
    for e in d["events"]:
        rng(e["date"])
    for lit in sorted(literals):
        y, prec, approx = parse_date(lit)
        print(f"{lit}\t{y}\t{prec}\t{str(approx).lower()}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "supabase", "seed.sql"))
    ap.add_argument("--dump-dates", action="store_true")
    args = ap.parse_args()
    if args.dump_dates:
        dump_dates()
        sys.exit(0)
    sql = generate()
    with open(args.out, "w", encoding="utf-8") as f:
        f.write(sql)
    print(f"wrote {os.path.relpath(args.out, ROOT)} ({sql.count(chr(10))} lines)")
