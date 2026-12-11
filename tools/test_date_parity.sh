#!/usr/bin/env bash
# Verifies that the Python seed generator and the Swift HistoricalDateParser agree on every date
# literal in the seed dataset. Requires Docker (swift:6.0-noble image).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
python3 "$ROOT/tools/generate_seed_sql.py" --dump-dates > "$WORK/python.tsv"
cut -f1 "$WORK/python.tsv" > "$WORK/literals.txt"
mkdir -p "$WORK/parity/Sources/parity"
cat > "$WORK/parity/Package.swift" <<'SWIFT'
// swift-tools-version:5.9
import PackageDescription
let package = Package(name: "parity", platforms: [.macOS(.v14)], dependencies: [.package(path: "/pkg")],
  targets: [.executableTarget(name: "parity", dependencies: [.product(name: "TimeMachineKit", package: "pkg")])])
SWIFT
cat > "$WORK/parity/Sources/parity/main.swift" <<'SWIFT'
import Foundation
import TimeMachineKit
let lines = try String(contentsOfFile: "/work/literals.txt", encoding: .utf8).split(separator: "\n")
for l in lines {
    guard let d = HistoricalDateParser.parse(String(l)) else { print("\(l)\tPARSE_ERROR"); continue }
    print("\(l)\t\(d.astronomicalYear)\t\(d.precision.rawValue)\t\(d.isApproximate)")
}
SWIFT
docker run --rm -v "$ROOT/Packages/TimeMachineKit":/pkg -v "$WORK":/work -w /work/parity swift:6.0-noble \
  swift run -c release parity 2>/dev/null | grep -P '\t' > "$WORK/swift.tsv"
if diff -u "$WORK/python.tsv" "$WORK/swift.tsv"; then
  echo "date parity OK: $(wc -l < "$WORK/python.tsv") literals agree"
else
  echo "date parity FAILED" >&2; exit 1
fi
