# sfsports.ai

After a basketball game, a coach opens one page that says what to fix, shows the plays behind every number, and counts it again next game.

**Status: early build.** The teams and seasons in this repository are invented. There is no real team data, film or player name here, and none may be added.

| Folder | What it does |
|---|---|
| `engine/` | Turns a play-by-play into possessions, 17 measures, fixes and next-game verdicts. Plain code, no AI. See `engine/MEASURES.md`. |
| `readers/` | Reads one common kind of college stats page into the shared shapes. |
| `film/` | Python. Finds the game clock on the picture, reads it, and finds each play on film. |
| `report/` | Turns a team's saved games into finished reports, and a play into its place on the film. |
| `shapes/` | The data shapes everything shares. |
| `games/` | Generates the invented seasons. |
| `page/` | The clickable demo: one HTML file, no server. |
| `checks/` | Tests written separately from the code they check. |

## Run it
Needs Node 22 and Python 3.12 or newer.

```bash
npm install
npm run build:demo      # writes page/dist/app.html, open it in a browser
npm run test:engine
pip install -r film/requirements.txt && npm run test:film
```

## Rules
1. A number on screen always opens the plays behind it. Nothing made up is shown as real.
2. When the software is not sure, it says so.
3. Film, saved stats pages and real team data never go in this repository.

No licence is granted yet. All rights reserved.

## The web app

`apps/web` is Next.js and TypeScript. Coaches sign in with an emailed code, make a team, add games, invite people and send film.

- **Privacy** is enforced in the database (`supabase/migrations`), not only in the pages. `apps/web/tests/privacy.test.ts` tries to break it as real signed-in users.
- **Film** goes from the browser straight to storage in 16 MB parts. A dropped upload sends only the missing parts.
- **Slow work** waits in the `jobs` table for a background worker. `film/worker.py` takes one job at a time. First it checks that a film arrived whole and can be read, which takes seconds. Then it finds the game clock on the picture and reads it through the film, which takes minutes. Run more of them to go faster, and give one `--kind read_film` so long jobs never hold up a new film.
- **Reports** are made once, when a coach adds a saved stats page, and stored. Opening one only reads it. The page itself is not kept, only the plays.

Run it on your own computer (needs Docker and Node 22):

```
npm ci
pip install "moto[server]==5.2.7"   # stands in for film storage
npm run db:start
npm run dev:env -w apps/web
npm run dev:storage -w apps/web     # in its own window
npm run worker                      # in its own window, after pip install -r film/requirements.txt; needs ffmpeg
npm run build -w apps/web && npm start -w apps/web
```

Open http://127.0.0.1:3000. Sign-in codes arrive at http://127.0.0.1:54324. Tests: `npm test -w apps/web` and `npm run test:e2e -w apps/web`.

Before going live: turn on email confirmation in the hosted project as in `supabase/config.jsonc`, set the site's address there, and either use the code email template or set `SIGN_IN_BY=link`.

Everything can run on Supabase's free plan for a trial: set `FILM_ENDPOINT` to the project's S3 address and `FILM_MAX_MB=50`. That plan stores 1 GB in files of up to 50 MB, so clips and not whole games, and its own emails only reach the project's own team, two an hour. For real games, point the same settings at bigger storage.
