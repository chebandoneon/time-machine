#!/usr/bin/env bash
# Applies the migration and seed to a throwaway PostGIS container and runs SQL assertions.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
NAME="timemachine-postgis-test-$$"
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=test postgis/postgis:16-3.4 >/dev/null
trap 'docker stop "$NAME" >/dev/null' EXIT
for _ in $(seq 1 60); do docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 2
run() { docker exec -i "$NAME" psql -q -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
run < "$ROOT/supabase/tests/supabase_stubs.sql"
run < "$ROOT/supabase/migrations/20261211000001_initial_schema.sql"
run < "$ROOT/supabase/seed.sql"
run -t < "$ROOT/supabase/tests/assertions.sql"
