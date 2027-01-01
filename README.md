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
| `art/` | Draws the bridge pictures the pages use. `node art/make.mjs` paints them again. |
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
- **The film room** is one page for one game: the film, every play from the official record beside it, filters, slow motion and keys. Its list is counted when the page opens, with accepted corrections in it. It works with film alone.
- **Many games at once:** saved stats pages chosen together on the team's page are sent one by one, and each becomes a game or joins the one already there that day. The reports are made once, at the end.
- **Tags** are plays a coach marks by hand in the film room, for games with no stats page. Their totals are counted apart and never mixed with the official record. A tag keeps which film it was made on.
- **A clock we cannot find** is shown to us by a coach, who draws a box round it. The worker then looks only there. With no clock on the picture, a coach presses "Happens now" on a play, and `nearby` in `report/film.mjs` places the plays around it, as sure only when the clock cannot have stopped in between.
- **What coaches say** is kept beside the official record, never in it (`report/edits.mjs`). A play marked wrong still counts until a coach accepts it, and a picked fix is judged in every later report. Each of these changes makes the reports again from that game on.

### Run it on your own computer

Install two things first: [Docker Desktop](https://docs.docker.com/get-started/get-docker/) and [Node 22](https://nodejs.org) or newer. Open Docker Desktop once, then:

```
npm start
```

That starts the database, sign-in, film storage, two film workers and the app, and opens http://127.0.0.1:3000, or the next free address if another program has that one. The first time downloads about 2 GB. Sign in with any email address: nothing is really sent, and the code appears in the window where you ran `npm start`. Press Ctrl-C to stop. Teams, games and film stay on your computer, inside Docker, until you run `npx supabase stop --no-backup`, which deletes them.

Film can be up to 20 GB, and needs about twice its size free in Docker while it is being sent.

### Connect the AI

"Ask" in the film room answers typed questions about a game, for a few cents each. "AI plays" watches the film of a game with no stats page and suggests plays, for about $3 a full game by our estimate. Both are off until you connect them.

1. Make an account at [openrouter.ai](https://openrouter.ai), add credit, and make a key with a credit limit that resets every month.
2. Run `npm run ai`, and paste the key there. It also asks for the most this app may spend a month. Never put the key in this repository or in a chat.
3. Restart the app.

Only the key you enter this way is used. One that your computer keeps for other programs is ignored.

The AI only turns a question into searches. Our own code finds the plays and counts them (`ask/game.mjs`), and every number in an answer must come from a search the answer names, or it is not shown (`ask/check.mjs`). The final score, and clock times, lengths of time or places in order (such as "3rd") from the question, may be repeated without one. An answer that names no search is not shown in the AI's words at all. The check does not read meaning: it cannot tell when two counted numbers are swapped, or when the words around them are wrong. So the counts are always listed under the answer, and each one opens its plays. Names on the two rosters are swapped for player numbers before a question is sent, and OpenRouter is told to use only services that keep nothing and train on nothing. A name that is on neither roster is sent as you type it. Film is sent only when a coach presses a button under "AI plays": the pictures, without sound, in pieces of about half a minute (`film/plays.py`). What comes back is a suggestion, and counts for nothing until a coach keeps it. Questions and film share the one monthly limit. `npm run ai off` turns it off. `AI_MODEL` and `AI_FILM_MODEL` in `apps/web/.env.ai.local` pick other models.

### Keep a copy

Stop the app, then run `npm run backup`. It saves everything (people, teams, games, tags and film) to a new folder in `sfsports-backups` in your home folder, or to the folder you name after it. A copy is as big as your film, so an outside drive is a good place. To bring one back, run `npm run restore -- <folder>`. It checks the copy first, and saves what is there now before it replaces it.

### Work on it

`npm start` builds the app once. To see changes as you make them, use `npm run db:start`, `npm run dev:env -w apps/web` and `npm run dev -w apps/web`. To run the film worker without Docker: `pip install -r film/requirements.txt`, install ffmpeg, then `npm run worker`. Tests need the app and database running (with `SITE` set to the address it printed, if that is not port 3000): `npm test -w apps/web`, `npm run test:worker` and `npm run test:e2e -w apps/web`. Turn the workers in Docker off first (`docker stop sfsports-read-film sfsports-read-clock`), or they take the tests' jobs.

Before going live: turn on email confirmation in the hosted project as in `supabase/config.jsonc`, set the site's address there, and either use the code email template or set `SIGN_IN_BY=link`.

Everything can run on Supabase's free plan for a trial: set `FILM_ENDPOINT` to the project's S3 address and `FILM_MAX_MB=50`. That plan stores 1 GB in files of up to 50 MB, so clips and not whole games, and its own emails only reach the project's own team, two an hour. For real games, point the same settings at bigger storage.
