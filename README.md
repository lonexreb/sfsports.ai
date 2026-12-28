# sfsports.ai

After a basketball game, a coach opens one page that says what to fix, shows the plays behind every number, and counts it again next game.

**Status: early build.** The teams and seasons in this repository are invented. There is no real team data, film or player name here, and none may be added.

| Folder | What it does |
|---|---|
| `engine/` | Turns a play-by-play into possessions, 17 measures, fixes and next-game verdicts. Plain code, no AI. See `engine/MEASURES.md`. |
| `readers/` | Reads one common kind of college stats page into the shared shapes. |
| `film/` | Python. Reads the game clock on the picture and finds each play on film. |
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
