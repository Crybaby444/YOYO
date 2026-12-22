#!/usr/bin/env bash
# Runs scripts/restore-db.sh (the script behind .github/workflows/restore.yml) against throwaway local
# databases: a real pg_dump of the real migrations, encrypted as backup.yml does, restored by a role that is
# not a superuser (as on Neon), plus every case it must refuse. Needs a local Postgres 17 with a role that
# may create databases, pg_dump/pg_restore/psql 17, gpg, node, and `pnpm install`.
#   bash scripts/tests/restore-db.test.sh
#   PG_ROLE=yoyo PG_HOST=localhost PG_PORT=5432   (defaults)
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
script="$root/scripts/restore-db.sh"
role="${PG_ROLE:-yoyo}" host="${PG_HOST:-localhost}" port="${PG_PORT:-5432}"
password="${PG_PASSWORD:-canary-pw-5150}"
# shellcheck disable=SC2016
pass='a long passphrase; with $(odd) "marks"'
email='canary.person@private.example'
prefix="yoyo_restoretest_$$"
tmp="$(mktemp -d)"
mkdir -p "$tmp/work" "$tmp/bin"

url() { printf 'postgresql://%s:%s@%s:%s/%s?sslmode=disable' "$role" "$password" "$host" "$port" "$1"; }
sql() { psql -X -q -v ON_ERROR_STOP=1 -At "$(url "$1")" -c "$2"; }
databases=()
create() {
  sql postgres "CREATE DATABASE \"${prefix}_$1\" TEMPLATE template0"
  databases+=("${prefix}_$1")
}
cleanup() {
  for db in ${databases[@]+"${databases[@]}"}; do sql postgres "DROP DATABASE IF EXISTS \"$db\"" || true; done
  rm -rf "$tmp"
}
trap cleanup EXIT

count=0
ok() { count=$((count + 1)); echo "  ok  $1"; }
die() { echo "FAIL  $1"; sed 's/^/      | /' "$tmp/out" 2>/dev/null || true; exit 1; }

# run <subcommand> [NAME=value …]: the script with good values, any of them overridden.
run() {
  local command="$1"; shift
  env -i PATH="$PATH" HOME="$tmp" LANG="${LANG:-en_US.UTF-8}" TMPDIR="$tmp/work" PG_BIN="${PG_BIN:-}" \
    CONFIRM=RESTORE BACKUP_RUN_ID=50011147663 BACKUP_PASSPHRASE="$pass" BACKUP_DIR="$tmp/backup" \
    BACKUP_DATABASE_URL="$(url "${prefix}_src")" RESTORE_DATABASE_URL="$(url "${prefix}_dst")" \
    "$@" bash "$script" "$command" > "$tmp/out" 2>&1
}
no_leaks() {
  local word
  for word in "$email" "$password" "$pass" "$host" "$role@" "${prefix}" 'postgresql://u' ep-a-1 db.example; do
    if grep -qF -- "$word" "$tmp/out"; then die "$1: the output shows '$word'"; fi
  done
  [ -z "$(ls -A "$tmp/work")" ] || die "$1: temporary files are left behind"
}
refuses() { # <name> <text the message must have> <subcommand> [NAME=value …]
  local name="$1" text="$2"; shift 2
  if run "$@"; then die "$name: not refused"; fi
  grep -qiF -- "$text" "$tmp/out" || die "$name: refused, but without '$text'"
  no_leaks "$name"
  ok "$name"
}
tables() { sql "$1" "SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r','p','v','m','S','f')"; }
encrypt() { # <database> <directory>
  mkdir -p "$2"
  pg_dump --format=custom --no-owner --no-privileges "$(url "$1")" \
    | gpg --batch --yes --symmetric --cipher-algo AES256 --passphrase "$pass" -o "$2/yoyo-2026-12-17.dump.gpg" 2>/dev/null
}

echo "Preparing the databases"
export GNUPGHOME="$tmp/gnupg"; mkdir -m 700 "$GNUPGHOME"
create src; create dst
(cd "$root/apps/api" && DATABASE_URL="$(url "${prefix}_src")" ./node_modules/.bin/prisma migrate deploy > "$tmp/out" 2>&1) || die 'migrations'
sql "${prefix}_src" "INSERT INTO \"Setting\" (key, value, \"updatedAt\") VALUES ('canary', to_jsonb('$email'::text), now())"
encrypt "${prefix}_src" "$tmp/backup"
# In a second backup the database itself makes the copy fail, with the person's row in Postgres' message.
create bad
sql "${prefix}_bad" "CREATE TABLE _prisma_migrations (migration_name text, finished_at timestamptz, rolled_back_at timestamptz);
  CREATE TABLE a_first (id int); INSERT INTO a_first VALUES (1);
  CREATE TABLE people (email text CHECK (current_database() = '${prefix}_bad')); INSERT INTO people VALUES ('$email')"
encrypt "${prefix}_bad" "$tmp/bad"

echo "Refusals"
for command in check restore; do
  refuses "$command: wrong confirmation" 'type RESTORE' $command CONFIRM=restore
  refuses "$command: no confirmation" 'type RESTORE' $command CONFIRM=
  refuses "$command: run id with shell in it" 'run id' $command "BACKUP_RUN_ID=1; touch $tmp/pwned"
  # shellcheck disable=SC2016
  refuses "$command: run id with a substitution" 'run id' $command 'BACKUP_RUN_ID=$(id)'
  refuses "$command: run id on two lines" 'run id' $command "BACKUP_RUN_ID=1
2"
  for name in RESTORE_DATABASE_URL BACKUP_DATABASE_URL BACKUP_PASSPHRASE; do
    refuses "$command: $name missing" "$name" $command "$name="
  done
  refuses "$command: target is the backup's database" 'same database' $command "RESTORE_DATABASE_URL=$(url "${prefix}_src")"
done
[ ! -e "$tmp/pwned" ] || die 'the run id was executed'
neon='postgresql://u:p@ep-a-1.eu-central-1.aws.neon.tech/neondb?sslmode=require'
refuses 'same database through the pooler' 'same database' check "RESTORE_DATABASE_URL=$neon" \
  'BACKUP_DATABASE_URL=postgres://x:y@EP-a-1-pooler.eu-central-1.aws.neon.tech:5432/neondb'
refuses 'pooled target' 'pool' check \
  'RESTORE_DATABASE_URL=postgresql://u:p@ep-b-2-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require'
refuses 'a whole psql command pasted' 'only the address' check "RESTORE_DATABASE_URL=psql '$neon'"
refuses 'unreadable address' 'RESTORE_DATABASE_URL' check 'RESTORE_DATABASE_URL=postgresql://u:p%zz@h/db'
refuses 'address with its own host parameter' 'parameter' check "RESTORE_DATABASE_URL=$(url "${prefix}_dst")&host=other"
refuses 'unreadable address of the backup' 'BACKUP_DATABASE_URL' check 'BACKUP_DATABASE_URL=nonsense'
refuses 'database that does not exist' 'does not exist' check "RESTORE_DATABASE_URL=$(url "${prefix}_none")"

create full; sql "${prefix}_full" 'CREATE TABLE keep (id int); INSERT INTO keep VALUES (7)'
create view; sql "${prefix}_view" 'CREATE VIEW v AS SELECT 1 AS one'
for command in check restore; do
  refuses "$command: target has a table" 'not empty' $command "RESTORE_DATABASE_URL=$(url "${prefix}_full")"
  refuses "$command: target has only a view" 'not empty' $command "RESTORE_DATABASE_URL=$(url "${prefix}_view")"
done
[ "$(sql "${prefix}_full" 'SELECT id FROM keep')" = 7 ] || die 'the table of the full target changed'

refuses 'wrong passphrase' 'BACKUP_PASSPHRASE' restore BACKUP_PASSPHRASE=wrong
refuses 'no backup file' 'backup file' restore "BACKUP_DIR=$tmp/bin"
mkdir "$tmp/cut"; head -c 3000 "$tmp/backup/yoyo-2026-12-17.dump.gpg" > "$tmp/cut/yoyo-2026-12-17.dump.gpg"
refuses 'cut-off backup' 'decrypt' restore "BACKUP_DIR=$tmp/cut"
[ "$(tables "${prefix}_dst")" = 0 ] || die 'a refused restore wrote to the target'

refuses 'a failure half-way' 'nothing was kept' restore "BACKUP_DIR=$tmp/bad"
grep -q 'rows of table people' "$tmp/out" || die 'the failure does not name the object'
[ "$(tables "${prefix}_dst")" = 0 ] || die 'a failed restore left tables behind'
create clash; sql "${prefix}_clash" 'CREATE FUNCTION yoyo_fold(value text) RETURNS text LANGUAGE sql AS $$ SELECT value $$'
refuses 'a target that already has one of the functions' 'nothing was kept' restore "RESTORE_DATABASE_URL=$(url "${prefix}_clash")"
grep -q 'in: CREATE FUNCTION public.yoyo_fold' "$tmp/out" || die 'the failure does not name the function'
[ "$(tables "${prefix}_clash")" = 0 ] || die 'a failed restore left tables behind'

# A server of another version, and the TLS mode for a remote address: a stand-in for psql.
real_bin="$(dirname "$(command -v psql)")"
for tool in pg_restore pg_dump; do ln -s "$real_bin/$tool" "$tmp/bin/$tool"; done
cat > "$tmp/bin/psql" <<STUB
#!/usr/bin/env bash
echo "\$PGSSLMODE" > "$tmp/sslmode"
case "\$*" in *server_version_num*) echo 180001 ;; *) exec "$real_bin/psql" "\$@" ;; esac
STUB
chmod +x "$tmp/bin/psql"
PG_BIN="$tmp/bin" refuses 'Postgres 18 target' 'Postgres 17' check
PG_BIN="$tmp/bin" refuses 'remote target without sslmode' 'Postgres 17' check \
  'RESTORE_DATABASE_URL=postgresql://u:p@db.example/neondb'
[ "$(cat "$tmp/sslmode")" = require ] || die 'a remote target is reached without TLS'
refuses 'remote target with sslmode=disable' 'sslmode' check \
  'RESTORE_DATABASE_URL=postgresql://u:p@db.example/neondb?sslmode=disable'

echo "Fetching the backup (stand-in for gh)"
cat > "$tmp/bin/gh" <<'STUB'
#!/usr/bin/env bash
if [ "$1" = api ]; then printf '%s\n' "$FAKE_RUN"; exit; fi
while [ $# -gt 0 ]; do [ "$1" = -D ] && dir="$2"; shift; done
mkdir -p "$dir"; for file in $FAKE_FILES; do echo x > "$dir/$file"; done
STUB
chmod +x "$tmp/bin/gh"
good_run='.github/workflows/backup.yml main success'
fetch() { FETCHED="$tmp/fetched$RANDOM"; }
common=("PATH=$tmp/bin:$PATH" GITHUB_REPOSITORY=o/r GH_TOKEN=x)
fetch; refuses 'run of another workflow' 'backup.yml' fetch "${common[@]}" "BACKUP_DIR=$FETCHED" 'FAKE_RUN=.github/workflows/ci.yml main success'
fetch; refuses 'run of another branch' 'main' fetch "${common[@]}" "BACKUP_DIR=$FETCHED" 'FAKE_RUN=.github/workflows/backup.yml evil success'
fetch; refuses 'failed run' 'success' fetch "${common[@]}" "BACKUP_DIR=$FETCHED" 'FAKE_RUN=.github/workflows/backup.yml main failure'
fetch; refuses 'run without a backup' 'backup file' fetch "${common[@]}" "BACKUP_DIR=$FETCHED" "FAKE_RUN=$good_run" FAKE_FILES=
fetch; run fetch "${common[@]}" "BACKUP_DIR=$FETCHED" "FAKE_RUN=$good_run" FAKE_FILES=yoyo-2026-12-17.dump.gpg || die 'good run'
ok 'good run'

echo "Restore"
run check || die 'check of an empty target'
no_leaks 'check'; ok 'check of an empty target'
run restore || die 'restore'
no_leaks 'restore'; ok 'restore'
last="$(find "$root/apps/api/prisma/migrations" -mindepth 1 -maxdepth 1 -type d -exec basename {} \; | sort | tail -1)"
grep -qF "$last" "$tmp/out" || die 'the last migration is not shown'
grep -qE '^ *Setting +1$' "$tmp/out" || die 'the row counts are not shown'
[ "$(sql "${prefix}_dst" "SELECT value #>> '{}' FROM \"Setting\" WHERE key = 'canary'")" = "$email" ] || die 'the row did not arrive'
[ "$(sql "${prefix}_dst" "SELECT yoyo_fold('Velosipēds')")" = velosipeds ] || die 'yoyo_fold does not work'
shape() { pg_dump --schema-only --no-owner --no-privileges "$(url "$1")" | grep -vE '^\\(un)?restrict'; }
diff <(shape "${prefix}_src") <(shape "${prefix}_dst") > "$tmp/out" || die 'the two schemas differ'
ok 'data, search function and schema are the same'
refuses 'a second restore' 'not empty' restore

echo "Workflow file"
workflow="$root/.github/workflows/restore.yml"
cp "$workflow" "$tmp/out"
expressions="$(grep -E '\$\{\{' "$workflow")"
if grep -qvE '^ +[A-Z_]+: \$\{\{ (inputs|secrets|github)\.[A-Za-z_]+ \}\}$' <<< "$expressions"; then die 'an expression outside env:'; fi
code="$(grep -vE '^ *#' "$workflow")"
if grep -qE 'upload-artifact|--clean|pull_request|schedule:|push:' <<< "$code"; then die 'something that must not be there'; fi
ok 'expressions only in env:, started by hand only, nothing uploaded'

echo "All $count checks passed."
