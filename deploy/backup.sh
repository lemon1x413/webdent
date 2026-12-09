#!/bin/sh
# Daily backup of the database and the X-ray/photo files (NFR: daily backup). Run on the server
# from the repository root; cron example (03:00 every night):
#   0 3 * * * cd /opt/webdent && sh deploy/backup.sh >> backups/backup.log 2>&1
# Restore:
#   docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T db \
#     pg_restore -U webdent -d webdent --clean --if-exists < backups/db-<date>.dump
#   docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T api \
#     tar -xf - -C /data < backups/uploads.tar
set -e
compose="docker compose -f docker-compose.prod.yml --env-file deploy/.env"
dir=${BACKUP_DIR:-backups}
keep_days=${BACKUP_KEEP_DAYS:-7}
stamp=$(date +%Y-%m-%d_%H%M)
mkdir -p "$dir"

# The database first: an image added after the dump is then in the archive too, while the
# other order could leave rows pointing to files that are not in the backup.
$compose exec -T db pg_dump -U webdent -Fc webdent > "$dir/db-$stamp.dump.part"
mv "$dir/db-$stamp.dump.part" "$dir/db-$stamp.dump"
# Images are only added (and removed with their clinic), so one current copy is enough; a copy
# per day would take the whole image store again every night. Not compressed: JPEG and PNG are.
$compose exec -T api tar -cf - -C /data uploads > "$dir/uploads.tar.part"
mv "$dir/uploads.tar.part" "$dir/uploads.tar"

# Old dumps go after the new ones are complete, so a failed night never leaves zero backups.
find "$dir" -name 'db-*.dump' -mtime +"$keep_days" -delete
echo "$(date '+%F %T') backup $stamp done"
