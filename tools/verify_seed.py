#!/usr/bin/env python3
"""Check the curated seed against the live sources it cites.

Run on a machine with normal internet access (the development container could not reach
Wikimedia). Standard library only:

    python3 tools/verify_seed.py --contact "https://github.com/your-org/time-machine"

For every place it:
  1. requests each cited source URL and records the HTTP status (redirects followed);
  2. resolves the Wikipedia article to its Wikidata item and coordinate (P625);
  3. measures the distance between the seed coordinate and Wikidata's, and flags it when the
     distance is larger than the place's declared uncertainty radius.

It never edits the seed. It writes tools/seed_verification_report.json and prints a summary;
a curator then reviews the flags and updates tools/seed_authoring/build_seed.py (e.g. marks a
source "verified" with its accessedOn date, or corrects a coordinate) and regenerates.

Exit status is 1 when any source is unreachable or any coordinate is outside its radius.
"""
import argparse
import json
import math
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "Packages/TimeMachineKit/Sources/TimeMachineKit/Resources/Seed"
REPORT = ROOT / "tools/seed_verification_report.json"
RADIUS = {"verified": 25, "approximate": 150, "area": 400, "representative": 600, "uncertain": 1000}


class Client:
    def __init__(self, contact: str, delay: float):
        self.ua = f"TimeMachineSeedVerifier/1.0 ({contact})"
        self.delay = delay
        self.last = 0.0

    def get(self, url: str, method: str = "GET"):
        wait = self.delay - (time.monotonic() - self.last)
        if wait > 0:
            time.sleep(wait)
        self.last = time.monotonic()
        req = urllib.request.Request(url, method=method, headers={"User-Agent": self.ua, "Accept": "application/json, text/html"})
        for attempt in range(4):
            try:
                with urllib.request.urlopen(req, timeout=20) as r:
                    return r.status, r.read() if method == "GET" else b""
            except urllib.error.HTTPError as e:
                if e.code in (429, 503) and attempt < 3:
                    time.sleep(float(e.headers.get("Retry-After") or 2 ** attempt))
                    continue
                return e.code, b""
            except (urllib.error.URLError, TimeoutError) as e:
                if attempt < 3:
                    time.sleep(2 ** attempt)
                    continue
                return None, str(e).encode()
        return None, b""


def haversine(a, b):
    r = 6371008.8
    la1, la2 = math.radians(a[0]), math.radians(b[0])
    dla, dlo = la2 - la1, math.radians(b[1] - a[1])
    h = math.sin(dla / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dlo / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def wikidata_coordinate(client: Client, lang: str, title: str):
    q = urllib.parse.urlencode({"action": "query", "prop": "pageprops", "ppprop": "wikibase_item",
                                "titles": title, "redirects": 1, "format": "json"})
    status, body = client.get(f"https://{lang}.wikipedia.org/w/api.php?{q}")
    if status != 200:
        return None, None
    pages = json.loads(body)["query"]["pages"]
    qid = next(iter(pages.values())).get("pageprops", {}).get("wikibase_item")
    if not qid:
        return None, None
    status, body = client.get(f"https://www.wikidata.org/wiki/Special:EntityData/{qid}.json")
    if status != 200:
        return qid, None
    claims = json.loads(body)["entities"][qid]["claims"].get("P625", [])
    for c in claims:
        v = c["mainsnak"].get("datavalue", {}).get("value")
        if v:
            return qid, (v["latitude"], v["longitude"])
    return qid, None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--contact", required=True, help="project URL or mailbox for the User-Agent (Wikimedia policy)")
    ap.add_argument("--delay", type=float, default=0.5, help="seconds between requests")
    ap.add_argument("--city", action="append", help="limit to these city files (zurich, sofia, rome, istanbul)")
    args = ap.parse_args()
    client = Client(args.contact, args.delay)
    files = args.city or ["global", "zurich", "sofia", "rome", "istanbul"]
    report, problems, checked_urls = [], 0, {}

    for name in files:
        data = json.loads((SEED / f"{name}.json").read_text())
        for kind in ("places", "events", "civilizations", "cities"):
            for rec in data.get(kind, []):
                entry = {"file": name, "kind": kind, "id": rec["id"], "sources": []}
                for s in rec.get("sources", []):
                    url = s.get("url")
                    if not url:
                        continue
                    if url not in checked_urls:
                        checked_urls[url] = client.get(url, "HEAD")[0] or client.get(url)[0]
                    ok = checked_urls[url] == 200
                    problems += 0 if ok else 1
                    entry["sources"].append({"url": url, "status": checked_urls[url], "ok": ok})
                if kind == "places" and rec.get("wikipedia"):
                    w = rec["wikipedia"]
                    qid, coord = wikidata_coordinate(client, w["language"], w["title"])
                    entry["wikidata"] = qid
                    if coord:
                        seed = (rec["coordinate"]["latitude"], rec["coordinate"]["longitude"])
                        d = haversine(seed, coord)
                        limit = RADIUS.get(rec.get("locationPrecision", "uncertain"), 1000)
                        entry["coordinate"] = {"wikidata": coord, "distance_m": round(d), "allowed_m": limit, "ok": d <= limit}
                        problems += 0 if d <= limit else 1
                    else:
                        entry["coordinate"] = {"wikidata": None, "note": "no P625 on Wikidata"}
                report.append(entry)
                bad = [s["url"] for s in entry["sources"] if not s["ok"]]
                coord_bad = entry.get("coordinate", {}).get("ok") is False
                mark = "!!" if bad or coord_bad else "ok"
                extra = f" coord off by {entry['coordinate']['distance_m']} m" if coord_bad else ""
                print(flush=True, *[f"[{mark}] {name}/{rec['id']}{extra}{' unreachable: ' + ', '.join(bad) if bad else ''}"])

    REPORT.write_text(json.dumps({"checkedAt": time.strftime("%Y-%m-%d"), "problems": problems, "records": report}, indent=1))
    print(f"\n{len(report)} records, {len(checked_urls)} distinct URLs, {problems} problem(s). Report: {REPORT}")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
