#!/bin/sh
# Settings for your own computer: the local database and a stand-in for film storage.
set -e
cd "$(dirname "$0")"
npx supabase status --workdir ../.. -o env 2>/dev/null | sed -nE 's/^API_URL=/SUPABASE_URL=/p; s/^PUBLISHABLE_KEY=/SUPABASE_PUBLISHABLE_KEY=/p' > .env.local
cat >> .env.local <<'EOF'
FILM_ENDPOINT=http://127.0.0.1:5005
FILM_BUCKET=film
FILM_REGION=us-east-1
FILM_KEY_ID=local
FILM_SECRET=local
INSECURE_COOKIES=1
EOF
# The film worker has its own settings, so the website never holds the key that skips the privacy rules.
{ grep -E '^(SUPABASE_URL|FILM_)' .env.local; npx supabase status --workdir ../.. -o env 2>/dev/null | sed -n 's/^SECRET_KEY=/SUPABASE_SECRET_KEY=/p'; } > ../../film/.env.local
