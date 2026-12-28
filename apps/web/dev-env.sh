#!/bin/sh
# Settings for your own computer, all taken from the local Supabase: database, sign-in and film storage.
set -e
cd "$(dirname "$0")"
all=$(npx supabase status --workdir ../.. -o env 2>/dev/null)
one() { echo "$all" | sed -n "s/^$1=//p" | tr -d '"'; }
cat > .env.local <<EOF
SUPABASE_URL=$(one API_URL)
SUPABASE_PUBLISHABLE_KEY=$(one PUBLISHABLE_KEY)
FILM_ENDPOINT=$(one STORAGE_S3_URL)
FILM_BUCKET=film
FILM_REGION=$(one S3_PROTOCOL_REGION)
FILM_KEY_ID=$(one S3_PROTOCOL_ACCESS_KEY_ID)
FILM_SECRET=$(one S3_PROTOCOL_ACCESS_KEY_SECRET)
INSECURE_COOKIES=1
EOF
# The film worker has its own settings, so the website never holds the key that skips the privacy rules.
{ grep -E '^(SUPABASE_URL|FILM_)' .env.local; echo "SUPABASE_SECRET_KEY=$(one SECRET_KEY)"; } > ../../film/.env.local
