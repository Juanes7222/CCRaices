#!/bin/sh

(
  set -eu
  APP_PASSWORD="$(cat /run/secrets/postgres_app_password)" \
    psql --quiet --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password APP_PASSWORD
\getenv app_database POSTGRES_DB

SELECT 'CREATE ROLE ccraices_app LOGIN'
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ccraices_app')
\gexec

ALTER ROLE ccraices_app NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
REVOKE CONNECT ON DATABASE :"app_database" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"app_database" TO ccraices_app;
SQL
)
