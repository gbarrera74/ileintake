-- One-time MariaDB setup for the family dashboard. Run as the database administrator:
--   mariadb -u root -p < scripts/portal-db-setup.sql
-- Then edit the two passwords below FIRST (generate each with: openssl rand -base64 24).
--
-- The app's user can't drop tables or touch any other database. The backup user can only read.

CREATE DATABASE IF NOT EXISTS ile_portal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'ile_portal'@'localhost' IDENTIFIED BY 'CHANGE-ME-APP-PASSWORD';
-- CREATE and ALTER are for the app's own schema updates (lib/portal/db.ts); everything else is plain reading and writing.
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX ON ile_portal.* TO 'ile_portal'@'localhost';

CREATE USER IF NOT EXISTS 'ile_portal_backup'@'localhost' IDENTIFIED BY 'CHANGE-ME-BACKUP-PASSWORD';
GRANT SELECT, SHOW VIEW ON ile_portal.* TO 'ile_portal_backup'@'localhost';

FLUSH PRIVILEGES;
