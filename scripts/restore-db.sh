#!/usr/bin/env bash
# Restores the encrypted nightly backup (.github/workflows/backup.yml) into a NEW, EMPTY database.
# .github/workflows/restore.yml calls it; scripts/tests/restore-db.test.sh runs the same file locally.
#
#   scripts/restore-db.sh check     inputs, secrets, and that the target is empty; changes nothing
#   scripts/restore-db.sh fetch     downloads the encrypted backup of BACKUP_RUN_ID into BACKUP_DIR (needs gh)
#   scripts/restore-db.sh restore   check again, decrypt, restore in one transaction, compare the row counts
#
# Everything comes from the environment, never from arguments:
#   CONFIRM, BACKUP_RUN_ID, BACKUP_DIR, RESTORE_DATABASE_URL, BACKUP_DATABASE_URL, BACKUP_PASSPHRASE,
#   PG_BIN (optional: the folder of the Postgres 17 programs), and for fetch GH_TOKEN, GITHUB_REPOSITORY.
#
# The log of a public repository is public. So this prints row counts, table names and migration names only.
# Messages of psql, pg_restore, gpg and gh can hold addresses and rows: they go to a private file and are
# never shown as they are. The script never drops, cleans or overwrites anything.
set -euo pipefail
set +x
umask 077

fail() {
  if [ "${GITHUB_ACTIONS:-}" = true ]; then echo "::error::$1"; else echo "ERROR: $1"; fi
  exit 1
}

tmp=''
cleanup() { if [ -n "$tmp" ]; then rm -rf "$tmp"; fi; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

[ -z "${PG_BIN:-}" ] || PATH="$PG_BIN:$PATH"

check_inputs() {
  [ "${CONFIRM:-}" = RESTORE ] || fail 'Not confirmed: type RESTORE (capital letters) in the confirmation field.'
  check_run_id
}

check_run_id() {
  # The whole value, not one line of it: only digits.
  case "${BACKUP_RUN_ID:-}" in
    '' | *[!0-9]*) fail 'The run id of the backup must be a number (the last part of the address of its page).' ;;
  esac
  [ "${#BACKUP_RUN_ID}" -le 20 ] || fail 'The run id of the backup is too long.'
}

# Takes both addresses apart. Prints the target's user, password, host, port, database, sslmode and channel
# binding, one per line. An address is never part of a message.
read_addresses() {
  # shellcheck disable=SC2016
  node -e '
    const stop = (text) => { console.error(text); process.exit(1); };
    function parse(name) {
      const raw = (process.env[name] ?? "").trim();
      if (!/^postgres(ql)?:\/\//.test(raw))
        stop(`${name} must start with postgresql:// (paste only the address, without psql and quotes).`);
      try {
        const url = new URL(raw);
        const part = {
          user: decodeURIComponent(url.username),
          password: decodeURIComponent(url.password),
          host: decodeURIComponent(url.hostname).toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, ""),
          port: url.port || "5432",
          database: decodeURIComponent(url.pathname.slice(1)),
          query: url.searchParams,
        };
        if (!part.host || !/^[\w.-]+$/.test(part.database)) throw new Error();
        if (Object.values(part).some((v) => typeof v === "string" && /[\0-\x1f,]/.test(v) && v !== part.password))
          throw new Error();
        if (/[\0-\x1f]/.test(part.password)) throw new Error();
        for (const key of ["host", "hostaddr", "port", "dbname", "user", "password", "service"])
          if (part.query.has(key)) stop(`${name} has the parameter "${key}": paste the address as Neon gives it.`);
        return part;
      } catch {
        return stop(`${name} is not a readable database address: copy it again.`);
      }
    }
    const target = parse("RESTORE_DATABASE_URL");
    const live = parse("BACKUP_DATABASE_URL");
    // Neon: "-pooler" at the end of the first label is the same database through the connection pool.
    const direct = (host) => host.replace(/^([^.]+)-pooler(?=\.|$)/, "$1");
    if (direct(target.host) === direct(live.host) && target.database === live.database)
      stop("RESTORE_DATABASE_URL and BACKUP_DATABASE_URL are the same database: nothing is restored over the live one.");
    if (direct(target.host) !== target.host)
      stop("RESTORE_DATABASE_URL goes through the pool: in Neon switch Connection pooling off and copy the address again.");
    const local = ["localhost", "127.0.0.1", "::1"].includes(target.host);
    const ssl = target.query.get("sslmode") ?? (local ? "prefer" : "require");
    if (!["require", "verify-ca", "verify-full"].includes(ssl) && !(local && ["disable", "prefer"].includes(ssl)))
      stop("RESTORE_DATABASE_URL must have sslmode=require.");
    const binding = target.query.get("channel_binding") ?? "prefer";
    if (!["require", "prefer", "disable"].includes(binding))
      stop("RESTORE_DATABASE_URL has an unknown channel_binding: paste the address as Neon gives it.");
    const { user, password, host, port, database } = target;
    console.log([user, password, host, port, database, ssl, binding].join("\n"));
  ' 2> "$tmp/log"
}

query() { psql -X -q -A -t -v ON_ERROR_STOP=1 -c "$1" 2> "$tmp/log"; }

# Why the target did not answer, without the server's own words (they name the address and the user).
connection_problem() {
  case "$(cat "$tmp/log")" in
    *'password authentication failed'*) echo 'the password or the user in it is wrong' ;;
    *'does not exist'*) echo 'the database or the user in it does not exist' ;;
    *'could not translate host name'*) echo 'the host in it is unknown' ;;
    *quota*) echo 'the project is over its Neon quota' ;;
    *'timeout expired'* | *'timed out'*) echo 'the server did not answer in time' ;;
    *) echo 'the reason is not shown here because it may name the address' ;;
  esac
}

check_target() {
  local name parsed version relations
  for name in RESTORE_DATABASE_URL BACKUP_DATABASE_URL BACKUP_PASSPHRASE; do
    [ -n "${!name:-}" ] || fail "The secret $name is not set (Settings → Secrets and variables → Actions)."
  done
  # Settings left in the environment must not lead anywhere else.
  unset PGSERVICE PGSERVICEFILE PGHOSTADDR PGOPTIONS PGDATABASE PGHOST PGPORT PGUSER PGPASSWORD PGSSLROOTCERT
  parsed="$(read_addresses)" || fail "$(tail -1 "$tmp/log")"
  {
    IFS= read -r PGUSER; IFS= read -r PGPASSWORD; IFS= read -r PGHOST; IFS= read -r PGPORT
    IFS= read -r PGDATABASE; IFS= read -r PGSSLMODE; IFS= read -r PGCHANNELBINDING
  } <<< "$parsed"
  export PGUSER PGPASSWORD PGHOST PGPORT PGDATABASE PGSSLMODE PGCHANNELBINDING
  export PGPASSFILE=/dev/null PGCONNECT_TIMEOUT=30 PGAPPNAME=yoyo-restore

  version="$(query 'SHOW server_version_num')" \
    || fail "No connection to the database in RESTORE_DATABASE_URL: $(connection_problem)."
  # backup.yml dumps with pg_dump 17, which refuses a newer server: a Postgres 18 project would restore
  # today and have no nightly backup tomorrow.
  [ "${version%????}" = 17 ] || fail 'The target does not run Postgres 17: create the Neon project with version 17.'
  relations="$(query "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')")" \
    || fail "The target did not answer: $(connection_problem)."
  [ "$relations" = 0 ] \
    || fail "The target is not empty: schema public already has $relations tables, views or sequences. Nothing was changed."
  echo 'The target answers, runs Postgres 17 and is empty.'
}

# The one encrypted file in BACKUP_DIR.
backup_file() {
  local files
  files="$(find "${BACKUP_DIR:?}" -type f -name 'yoyo-*.dump.gpg' 2> /dev/null || true)"
  if [ -z "$files" ] || [ "$(printf '%s\n' "$files" | wc -l)" -ne 1 ]; then
    fail 'Expected exactly one backup file (yoyo-<date>.dump.gpg) in the artifact yoyo-db-backup.'
  fi
  printf '%s\n' "$files"
}

fetch() {
  local run file
  check_run_id
  # Only what the nightly workflow itself made on main: an artifact of any other run is refused.
  run="$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$BACKUP_RUN_ID" \
    --jq '[.path, .head_branch, .conclusion] | join(" ")' 2> "$tmp/log")" || fail 'GitHub has no run with this id.'
  [ "$run" = '.github/workflows/backup.yml main success' ] \
    || fail 'This run is not a backup: it must be a run of backup.yml, on main, with the result success.'
  gh run download "$BACKUP_RUN_ID" --repo "$GITHUB_REPOSITORY" --name yoyo-db-backup -D "${BACKUP_DIR:?}" \
    > "$tmp/log" 2>&1 || fail 'The artifact yoyo-db-backup of this run is gone (kept 30 days) or could not be downloaded.'
  file="$(backup_file)" || { echo "$file"; exit 1; }
  echo "Downloaded $(basename "$file"), still encrypted."
}

# Which object failed and the kind of error: names of the schema, which is public. The lines with rows
# (DETAIL, CONTEXT) are left out and the error is cut at its first quote.
restore_problem() {
  sed -nE \
    -e 's/^pg_restore: error: COPY failed for table "([A-Za-z0-9_]+)": ERROR:  ([^"]*).*$/  rows of table \1: \2/p' \
    -e 's/^pg_restore: error: could not execute query: ERROR:  ([^"]*).*$/  \1/p' \
    -e 's/^Command was: ([^(;]*).*$/  in: \1/p' "$tmp/log" | head -4
}

restore() {
  local file dump missing name
  file="$(backup_file)" || { echo "$file"; exit 1; }
  dump="$tmp/yoyo.dump"
  mkdir "$tmp/gnupg"
  # The same option as in backup.yml, so that the passphrase is read in the same way.
  GNUPGHOME="$tmp/gnupg" gpg --batch --quiet --passphrase "$BACKUP_PASSPHRASE" -o "$dump" -d "$file" 2> "$tmp/log" \
    || fail 'Could not decrypt the backup: BACKUP_PASSPHRASE is not the one it was made with, or the file is damaged.'

  pg_restore --list "$dump" > "$tmp/list" 2> "$tmp/log" || fail 'The decrypted file is not a pg_dump archive.'
  grep -q ' TABLE DATA public _prisma_migrations ' "$tmp/list" || fail 'This is not a backup of the Yoyo database.'
  # Extensions the backup creates that this server does not offer.
  missing=''
  # shellcheck disable=SC2013
  for name in $(sed -nE 's/^[0-9]+; [0-9]+ [0-9]+ EXTENSION - ([A-Za-z0-9_-]+) *$/\1/p' "$tmp/list"); do
    if [ "$(query "SELECT count(*) FROM pg_available_extensions WHERE name = '$name'")" != 1 ]; then
      missing="$missing $name"
    fi
  done
  [ -z "$missing" ] || fail "The target server does not offer these extensions:$missing."

  # Rows per table as the backup has them, counted from the stream: no row is printed or written.
  pg_restore --data-only -f - "$dump" 2> "$tmp/log" | awk '
    !copying && /^COPY public\./ {
      name = $0; sub(/^COPY public\./, "", name)
      if (name ~ /^"/) { sub(/^"/, "", name); sub(/".*/, "", name) } else sub(/ .*/, "", name)
      copying = 1; rows = 0; next }
    copying && $0 == "\\." { print name, rows; copying = 0; next }
    copying { rows++ }' | LC_ALL=C sort > "$tmp/expected" || fail 'The backup could not be read to its end.'

  echo 'Restoring in one transaction.'
  if ! pg_restore --single-transaction --exit-on-error --no-owner --no-privileges \
    --dbname="$PGDATABASE" "$dump" > /dev/null 2> "$tmp/log"; then
    restore_problem
    fail 'The restore failed and nothing was kept of the backup.'
  fi
  rm -f "$dump"

  query "SELECT c.relname || ' ' || (xpath('/row/n/text()',
      query_to_xml(format('SELECT count(*) AS n FROM public.%I', c.relname), false, true, '')))[1]::text
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'" > "$tmp/unsorted" \
    || fail 'The restore is done, but the rows could not be counted. Do not switch to this database.'
  LC_ALL=C sort "$tmp/unsorted" > "$tmp/actual"
  echo 'Rows per table:'
  awk '{ printf "  %-28s %s\n", $1, $2 }' "$tmp/actual"
  cmp -s "$tmp/expected" "$tmp/actual" \
    || fail 'The row counts differ from the backup. Do not switch to this database.'
  echo 'Every table has as many rows as the backup.'
  echo "Last applied migration: $(query 'SELECT migration_name FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name DESC LIMIT 1')"
  echo 'DONE: the backup is restored.'
}

command="${1:-}"
case "$command" in check | fetch | restore) ;; *) fail 'Usage: scripts/restore-db.sh check | fetch | restore' ;; esac
tmp="$(mktemp -d "${TMPDIR:-/tmp}/yoyo-restore.XXXXXX")"
case "$command" in
  check) check_inputs; check_target ;;
  fetch) fetch ;;
  restore) check_inputs; check_target; restore ;;
esac
