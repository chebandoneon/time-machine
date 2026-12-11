#!/usr/bin/env bash
# Verifies that the Python seed-SQL generator and the web app's date parser (web/src/core/dates.ts)
# agree on every date literal in the seed dataset, so the database and the app place every record
# in the same year. Requires Node.js 22.6+ (runs the TypeScript directly with type stripping).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
python3 "$ROOT/tools/generate_seed_sql.py" --dump-dates > "$WORK/python.tsv"
cut -f1 "$WORK/python.tsv" > "$WORK/literals.txt"
cp "$ROOT/web/src/core/dates.ts" "$WORK/dates.ts"
cat > "$WORK/parity.ts" <<'TS'
import { readFileSync } from "node:fs";
import { parseDate } from "./dates.ts";
for (const l of readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean)) {
  const d = parseDate(l);
  console.log(d ? `${l}\t${d.y}\t${d.precision}\t${d.approx}` : `${l}\tPARSE_ERROR`);
}
TS
node --experimental-strip-types --no-warnings "$WORK/parity.ts" "$WORK/literals.txt" > "$WORK/ts.tsv"
if diff -u "$WORK/python.tsv" "$WORK/ts.tsv"; then
  echo "date parity OK: $(wc -l < "$WORK/python.tsv") literals agree"
else
  echo "date parity FAILED" >&2; exit 1
fi
