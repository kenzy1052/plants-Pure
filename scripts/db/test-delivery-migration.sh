#!/usr/bin/env bash
# Tests supabase/migrations/20261210010000_delivery_foundation.sql on throwaway copies of the LIVE schema dump.
# Never point this at a real Supabase project: it drops and recreates the databases named below.
#   A) live schema -> delivery migration -> tests -> rollback -> re-apply -> tests
#   B) live schema -> Hubtel migration -> delivery migration -> tests
# Usage: PGHOST=localhost PGUSER=... PGPASSWORD=... scripts/db/test-delivery-migration.sh /path/to/pure5.sql
# The dump may be UTF-16 (as exported on Windows); it is converted. Needs psql/createdb/dropdb (PostgreSQL 16+).
set -euo pipefail
DUMP="${1:?path to schema dump (pure5.sql)}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
M="$ROOT/supabase/migrations"; R="$ROOT/supabase/rollback"; T="$ROOT/supabase/tests"

if file "$DUMP" | grep -q "UTF-16"; then iconv -f UTF-16 -t UTF-8 "$DUMP" > "$TMP/raw.sql"; else cp "$DUMP" "$TMP/raw.sql"; fi
# Drop psql 18 \restrict lines and PostgreSQL 17-only settings; normalise line endings.
tr -d '\r' < "$TMP/raw.sql" | sed '1s/^\xEF\xBB\xBF//' | grep -v '^\\restrict\|^\\unrestrict\|transaction_timeout' > "$TMP/dump.sql"
# auth.users rows are not in a public-schema dump: load data, add stub users for referenced ids, then the FKs.
LINE=$(grep -n 'FOREIGN KEY' "$TMP/dump.sql" | head -1 | cut -d: -f1)
CUT=$(awk -v l="$LINE" 'NR<l && /^-- Name: /{n=NR} END{print n-1}' "$TMP/dump.sql")
head -n "$CUT" "$TMP/dump.sql" > "$TMP/pre.sql"; tail -n +"$((CUT+1))" "$TMP/dump.sql" > "$TMP/post.sql"

load() {
  dropdb --if-exists "$1"; createdb "$1"
  psql -q -v ON_ERROR_STOP=1 -d "$1" -f "$T/00_supabase_shim.sql" >/dev/null 2>&1
  psql -q -d "$1" -c "drop schema public cascade" >/dev/null
  psql -q -v ON_ERROR_STOP=1 -d "$1" -f "$TMP/pre.sql" >/dev/null
  psql -q -v ON_ERROR_STOP=1 -d "$1" -c "insert into auth.users(id) select distinct x from (select user_id x from public.orders union select created_by from public.products union select updated_by from public.products union select id from public.profiles) s where x is not null on conflict do nothing" >/dev/null
  psql -q -v ON_ERROR_STOP=1 -d "$1" -f "$TMP/post.sql" >/dev/null
  psql -q -v ON_ERROR_STOP=1 -d "$1" -f "$T/01_supabase_public_state.sql" >/dev/null 2>&1
}
check() { psql -q -v ON_ERROR_STOP=1 -d "$1" -f "$T/10_delivery_foundation.test.sql" 2>&1 | grep -E 'OK|ERROR'; }

echo "== A: live schema"
load pp_delivery_a
psql -q -v ON_ERROR_STOP=1 -d pp_delivery_a -f "$M/20261210010000_delivery_foundation.sql"
check pp_delivery_a
psql -q -v ON_ERROR_STOP=1 -d pp_delivery_a -f "$R/20261210010000_delivery_foundation.down.sql"
psql -d pp_delivery_a -Atc "select 'tables left after rollback: ' || count(*) from pg_class where relname in ('delivery_quotes','order_deliveries')"
psql -q -v ON_ERROR_STOP=1 -d pp_delivery_a -f "$M/20261210010000_delivery_foundation.sql"
check pp_delivery_a
echo "== B: live schema + Hubtel migration"
load pp_delivery_b
psql -q -v ON_ERROR_STOP=1 -d pp_delivery_b -f "$M/20261206010000_hubtel_payments.sql" >/dev/null && echo "hubtel migration applied"
psql -q -v ON_ERROR_STOP=1 -d pp_delivery_b -f "$M/20261210010000_delivery_foundation.sql"
check pp_delivery_b
dropdb pp_delivery_a; dropdb pp_delivery_b
echo "== all passed"
