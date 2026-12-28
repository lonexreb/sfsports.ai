// The app: teams, a team's season, any game's report, and a fix followed through later games.
import { unpackSeason } from './pack.mjs';
import { openReport, emptyStore } from './report.mjs';
import { findClaims, MIN_EARLIER } from '#engine/claims.mjs';
import { judge } from '#engine/verdict.mjs';
import { writeVerdict } from '#engine/words.mjs';
import { esc } from './plays.mjs';

const teams = JSON.parse(document.getElementById('season').textContent).map(unpackSeason);
const $ = s => document.querySelector(s), app = $('#app');
const short = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const plural = (n, w, many = w + 's') => `${n} ${n === 1 ? w : many}`;
const won = (t, g) => g.final[t.us] > g.final[g.opp];

// ---- what the coach did, kept on this device ----
const KEY = 'sfsports.app.1', EMPTY = t => ({ today: t.today || t.games.length, ...emptyStore() });
const stores = new Map();
function load() {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage is off: picks last until the page closes */ }
  for (const t of teams) {
    const s = saved[t.id], ok = s && s.rev === rev(t);
    stores.set(t.id, ok ? { ...EMPTY(t), ...s, disagree: new Map(s.disagree) } : EMPTY(t));
  }
}
// Saved picks point at plays by id, so they are dropped when the season file changes.
const rev = t => `${t.games.length}:${t.games.at(-1).id}:${t.games.reduce((n, g) => n + g.events.length, 0)}`;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(teams.map(t => { const { showNext, allUnsure, ...s } = stores.get(t.id); return [t.id, { ...s, disagree: [...s.disagree], rev: rev(t) }]; })))); } catch { /* see load */ }
}

const seen = t => ({ ...t, games: t.games.slice(0, stores.get(t.id).today) }); // later games are never handed to a screen
const counts = new Map();
function fixCount(t, i) { // how many fixes game i has, with the corrections made so far
  if (i < MIN_EARLIER) return null;
  const c = stores.get(t.id).corrections.filter(x => x.status === 'accepted'), key = `${t.id}:${i}:${JSON.stringify(c.map(x => [x.eventId, x.field, x.to]))}`;
  if (!counts.has(key)) counts.set(key, findClaims({ ...t, games: t.games.slice(0, i + 1) }, t.games[i].id, c).fixes.length);
  return counts.get(key);
}

// ---- screens ----
const link = (href, inner, extra = '') => `<a class="row" href="${href}"${extra}>${inner}<i aria-hidden="true"></i></a>`;
function record(t, games) { const w = games.filter(g => won(t, g)).length; return `${w} won, ${games.length - w} lost`; }

function teamsScreen() {
  return `<section><h1>Your teams</h1><ul class="list">${teams.map(t => { const s = seen(t), n = stores.get(t.id).picks.length, g = s.games.at(-1);
    return `<li>${link('#/' + t.id, `<span><b>${esc(t.teams[t.us].name)}</b><span class="muted">${esc(t.squad || 'Basketball')}${t.real ? `. ${t.real.tag || 'Real stats, private'}` : ''}</span><span class="muted">${record(t, s.games)}. Last played ${short(g.date)}</span>${n ? `<span class="note">Working on ${plural(n, 'fix', 'fixes')}</span>` : ''}</span>`, ` data-team="${esc(t.id)}"`)}</li>`; }).join('')}</ul></section>`;
}

const wiped = new Map(); // what Start over cleared, until the coach leaves the page
function teamScreen(t) {
  const st = stores.get(t.id), s = seen(t), games = s.games, last = games.at(-1), left = t.games.length - games.length, n = fixCount(t, games.length - 1);
  const follow = st.picks.map(f => {
    const at = games.findIndex(g => g.id === f.triggerGame), since = games.slice(at + 1), v = judge(f, s, since.map(g => g.id), st.corrections), text = writeVerdict(v, f, s);
    return `<li>${link(`#/${t.id}/fix/${encodeURIComponent(f.id)}`, `<span><b>${esc(f.head)}</b><span class="note">${since.length ? esc(text.slice(0, text.indexOf('. ') + 1)) : 'Waiting for the next game.'}</span><span class="muted">${since.length ? plural(since.length, 'game') + ' since you picked it' : 'Picked after ' + esc(t.teams[games[at].opp].name)}</span></span>`, ` data-fix="${esc(f.id)}"`)}</li>`;
  }).join('');
  const word = (g, i) => { if (g.scoringOnly) return 'Real film'; const k = fixCount(t, i); return k === null ? 'Score only' : k ? plural(k, 'fix', 'fixes') : 'No fixes'; };
  return `<section><p class="date">${esc(t.squad || 'Basketball')}. ${record(t, games)}</p><h1>${esc(t.teams[t.us].name)}</h1>
<a class="latest" href="#/${t.id}/game/${last.id}"><span class="muted">Latest report, ${short(last.date)}</span><b>${won(t, last) ? 'Beat' : 'Lost to'} ${esc(t.teams[last.opp].name)} <span class="nb">${last.final[t.us]}-${last.final[last.opp]}</span></b><span class="go">${n ? `See ${plural(n, 'fix', 'fixes')}` : last.scoringOnly ? 'Watch the plays' : 'Open the report'}</span></a></section>
${last.scoringOnly ? '' : `<section><h2>Working on</h2>${follow ? `<ul class="list">${follow}</ul><a class="btn sheetlink" href="#/${t.id}/sheet">Practice sheet</a>` : '<p class="body">Nothing yet. Open a report and press "Work on this" on a fix. We then count it again after every game.</p>'}</section>`}
<section><h2>Games</h2><ul class="list">${games.map((g, i) => `<li>${link(`#/${t.id}/game/${g.id}`, `<span><b>${g.home === t.us ? '' : 'at '}${esc(t.teams[g.opp].name)}</b><span class="muted">${short(g.date)}. ${word(g, i)}</span></span><strong class="score">${won(t, g) ? 'W' : 'L'} ${g.final[t.us]}-${g.final[g.opp]}</strong>`, ` data-game="${esc(g.id)}"`)}</li>`).reverse().join('')}</ul></section>
${t.games.length < 2 ? '' : `<section class="replay"><h2>Replay the season</h2><p>${t.real ? 'This season is already played.' : 'This season is invented.'} You are standing after game ${games.length} of ${t.games.length}, so you can pick a fix and see what happens next.</p><div class="acts"><button class="btn main" data-day="next"${left ? '' : ' disabled'}>${left ? 'Play the next game' : 'Season finished'}</button>${left ? '<button class="btn" data-day="all">Show all games</button>' : ''}<button class="btn plain" data-day="reset">Start over</button></div>${wiped.has(t.id) ? '<p class="wiped">Picks and corrections cleared. <button class="small" data-day="undo">Undo</button></p>' : ''}</section>`}`;
}

// ---- moving between screens ----
let shown = null, report = null; const scrolls = new Map();
const say = t => { const n = $('#say'); n.textContent = ''; setTimeout(() => { n.textContent = t; }, 30); };
const parse = h => h.replace(/^#?\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch { return ''; } });
// Some places that show a page inside another do not allow a new address, so the route is also kept here.
let route = location.hash || '#/';
const go = h => { route = h; try { if (location.hash !== h) { location.hash = h; return; } } catch { /* use the route we kept */ } show(); };

function show() {
  const hash = route, [tid, kind, id] = parse(hash), t = teams.find(x => x.id === tid);
  if (shown !== null && shown !== hash) scrolls.set(shown, scrollY);
  const back = shown !== null && shown !== hash && seenBefore(hash);
  report = null;
  const old = $('#main'), main = old.cloneNode(false); old.replaceWith(main); // a new main drops the last screen's listeners
  $('#sample').textContent = !t ? 'Demo. Made-up teams unless marked.' : t.real ? t.real.top : 'Demo. Made-up team and numbers.';
  const crumb = (href, text) => { $('#crumb').innerHTML = href ? `<a href="${href}">${esc(text)}</a>` : ''; };
  const s = t && seen(t), store = t && stores.get(t.id), here = t && kind === 'game' ? s.games.findIndex(g => g.id === id) : -1, fix = t && kind === 'fix' ? store.picks.find(f => f.id === id) : null;
  document.title = t ? `${t.teams[t.us].name}, sfsports.ai` : 'sfsports.ai';
  const sheet = !!t && kind === 'sheet';
  if (here >= 0 || fix || sheet) {
    crumb('#/' + t.id, t.teams[t.us].name);
    const now = here >= 0 ? id : s.games.at(-1).id;
    report = openReport(s, { now, app: {
      store, save, fix: fix?.id, sheet, next: here >= 0 && here + 1 < t.games.length,
      go(where, x) {
        if (where === 'next') { store.today = Math.max(store.today, here + 2); save(); go(`#/${t.id}/game/${t.games[here + 1].id}`); }
        else go(`#/${t.id}` + (where === 'g' ? '/game/' + x : where === 'f' ? '/fix/' + encodeURIComponent(x) : where === 's' ? '/sheet' : ''));
      } } });
  } else if (t) {
    crumb('#/', 'All teams'); main.innerHTML = teamScreen(t);
    main.addEventListener('click', ev => {
      const b = ev.target.closest('[data-day]'); if (!b || b.disabled) return;
      const old = stores.get(t.id), day = b.dataset.day, had = old.picks.length + old.corrections.length + old.practice.length;
      if (day !== 'reset') { if (day === 'undo') stores.set(t.id, wiped.get(t.id)); wiped.delete(t.id); }
      if (day === 'reset') { if (had) wiped.set(t.id, old); stores.set(t.id, EMPTY(t)); } else if (day !== 'undo') store.today = b.dataset.day === 'all' ? t.games.length : store.today + 1;
      save(); show(); if (day === 'reset' && had) $('.wiped').scrollIntoView({ block: 'center' }); else scrollTo(0, 0); const n = seen(t).games.at(-1); say(day === 'reset' ? 'Started over. Picks cleared.' : day === 'undo' ? 'Your picks are back.' : `New report: ${t.teams[n.opp].name}.`);
    });
  } else { crumb(''); main.innerHTML = teamsScreen(); }
  const moved = shown !== null && shown !== hash; shown = hash;
  if (moved) { scrollTo(0, back ? scrolls.get(hash) || 0 : 0); const h = $('#main h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
}
// Going back returns to the same place on the page. A link always starts at the top.
let popped = false; addEventListener('popstate', () => { popped = true; setTimeout(() => { popped = false; }, 0); });
let clicked = false; document.addEventListener('click', ev => { if (ev.target.closest('a[href^="#"],button')) { clicked = true; setTimeout(() => { clicked = false; }, 100); } }, true);
const seenBefore = hash => popped && !clicked && scrolls.has(hash);

addEventListener('hashchange', () => { route = location.hash || '#/'; show(); });
document.addEventListener('click', ev => { const a = ev.target.closest('a[href^="#/"]'); if (a && !ev.metaKey && !ev.ctrlKey) { ev.preventDefault(); go(a.getAttribute('href')); } });
load(); show();
window.sf = { state: () => report?.state(), store: id => JSON.parse(JSON.stringify(stores.get(id))) };
