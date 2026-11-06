#!/usr/bin/env bash
# Nightly backup of the family dashboard: the MariaDB database plus the uploaded files,
# packed into one encrypted archive, with old archives cleaned up. See PORTAL.md → Backups.
#
# Settings (environment or /etc/ile-portal-backup.env):
#   PORTAL_BACKUP_DIR              where archives go, e.g. /var/backups/ile-portal   (required)
#   PORTAL_BACKUP_PASSPHRASE_FILE  file holding the archive passphrase, chmod 600     (required)
#   PORTAL_DB_NAME                 default ile_portal
#   PORTAL_DB_DEFAULTS_FILE        MariaDB option file with the backup user's login   (required)
#                                  [client]\nuser=ile_portal_backup\npassword=...   (chmod 600)
#   PORTAL_DATA_DIR                folder with the uploads (required)
#   PORTAL_BACKUP_KEEP             how many archives to keep, default 30
#   PORTAL_BACKUP_COPY_TO          optional rsync/scp destination for an off-server copy, e.g. backup@host:ile/
#
# Restore: see PORTAL.md. Never keep the passphrase or PORTAL_ENCRYPTION_KEY only on this server.
set -euo pipefail
umask 077

[ -f /etc/ile-portal-backup.env ] && . /etc/ile-portal-backup.env
: "${PORTAL_BACKUP_DIR:?set PORTAL_BACKUP_DIR}"
: "${PORTAL_BACKUP_PASSPHRASE_FILE:?set PORTAL_BACKUP_PASSPHRASE_FILE}"
: "${PORTAL_DB_DEFAULTS_FILE:?set PORTAL_DB_DEFAULTS_FILE}"
: "${PORTAL_DATA_DIR:?set PORTAL_DATA_DIR}"
DB="${PORTAL_DB_NAME:-ile_portal}"
KEEP="${PORTAL_BACKUP_KEEP:-30}"
DUMP="$(command -v mariadb-dump || command -v mysqldump)"

mkdir -p "$PORTAL_BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORK="$(mktemp -d "$PORTAL_BACKUP_DIR/.work.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

# One consistent snapshot of the database, without blocking the site while it runs.
"$DUMP" --defaults-extra-file="$PORTAL_DB_DEFAULTS_FILE" --single-transaction --quick --skip-lock-tables "$DB" > "$WORK/database.sql"
[ -s "$WORK/database.sql" ] || { echo "backup failed: empty database dump" >&2; exit 1; }

# The uploads (already encrypted by the app) ride along. A missing folder just means nobody has uploaded anything yet.
if [ -d "$PORTAL_DATA_DIR/uploads" ] || [ -d "$PORTAL_DATA_DIR/forms" ]; then
  tar -C "$PORTAL_DATA_DIR" -cf "$WORK/files.tar" $( [ -d "$PORTAL_DATA_DIR/uploads" ] && echo uploads ) $( [ -d "$PORTAL_DATA_DIR/forms" ] && echo forms )
else
  tar -cf "$WORK/files.tar" --files-from /dev/null
fi

OUT="$PORTAL_BACKUP_DIR/ile-portal-$STAMP.tar.enc"
tar -C "$WORK" -cf - database.sql files.tar \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass "file:$PORTAL_BACKUP_PASSPHRASE_FILE" -out "$OUT.partial"
mv "$OUT.partial" "$OUT"

# Prove the archive can be opened before trusting it.
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass "file:$PORTAL_BACKUP_PASSPHRASE_FILE" -in "$OUT" | tar -tf - >/dev/null \
  || { echo "backup failed: archive does not open" >&2; rm -f "$OUT"; exit 1; }

# Keep the newest $KEEP archives.
ls -1t "$PORTAL_BACKUP_DIR"/ile-portal-*.tar.enc 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f --

if [ -n "${PORTAL_BACKUP_COPY_TO:-}" ]; then
  rsync -a "$OUT" "$PORTAL_BACKUP_COPY_TO" || { echo "backup saved here but the off-server copy failed" >&2; exit 2; }
fi
echo "ok $(basename "$OUT") $(du -h "$OUT" | cut -f1)"
