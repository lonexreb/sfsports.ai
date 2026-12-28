// One game's report, or one fix followed through later games. Used alone (single.mjs) and inside the app (app.mjs).
import { MEASURES, compute, isUnknown } from '#engine/measures.mjs';
import { applyCorrections } from '#engine/corrections.mjs';
import { findClaims, MIN_EARLIER } from '#engine/claims.mjs';
import { writeClaim, writeVerdict } from '#engine/words.mjs';
import { pickFix, judge } from '#engine/verdict.mjs';
import { scoreStory } from '#engine/score.mjs';
import { assistDrawing } from './court.mjs';
import { describe, when, who, wordsFor, correctionWords, esc, SHORT } from './plays.mjs';
import { valueText, unitWords, isShare, countWords, denWord } from './numbers.mjs';
import { makePlayer } from './player.mjs';

// The player keeps its own listeners, so there is one for the whole page. It always asks the screen that is open now.
let desk = null, player = null;
const openPlayer = () => player ||= makePlayer(document.getElementById('player'), new Proxy({}, { get: (_, k) => desk[k] }));

// app: { store, save, go, next, fix } when the report is a screen in the app. Without it the report stands alone.
export function openReport(season, { now = season.tonight, app = null } = {}) {
const US = season.us, NOW = now, NEXT = app ? null : season.next, REAL = season.real || null; // REAL: a real game read from its public stats page, no film
const upTo = id => ({ ...season, games: season.games.slice(0, season.games.findIndex(g => g.id === id) + 1) });
const seasonTonight = upTo(NOW); // the next game is never handed to tonight's report
const raw = id => season.games.find(g => g.id === id);
const teamName = c => season.teams[c]?.name || c;
const nice = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const short = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const $ = (s, r = document) => r.querySelector(s);
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// Picks, corrections and lists. The app keeps them between screens; alone, a reload starts clean.
const S = app ? app.store : emptyStore();
S.showNext = false; S.allUnsure = false;
let V = {}; // everything worked out from S

const homeRow = g => `${teamName(g.us)} ${g.final[g.us]}, ${teamName(g.opp)} ${g.final[g.opp]}`;
const eventHome = new Map(), linkOf = new Map();
for (const g of season.games) { for (const e of g.events) eventHome.set(e.id, g.id); for (const l of g.links || []) linkOf.set(l.eventId, l); }
const pts = e => e.type === 'ft' ? (e.made ? 1 : 0) : e.type === 'shot' && e.made ? (e.kind === 'three' ? 3 : 2) : 0;

// The follow-up at the top: in this sample, one fix picked after an earlier game and checked in the games since.
const sampleFollow = () => {
  const i = season.games.findIndex(g => g.id === NOW);
  for (let k = i - 1; k >= 5; k--) {
    const id = season.games[k].id, s = upTo(id), c = findClaims(s, id).fixes[0];
    if (c) return { fix: { ...pickFix(c, s, id, 'sample', season.games[k].date + 'T22:00:00Z') }, claim: c, text: writeClaim(c, s), trigger: id, games: season.games.slice(k + 1, i + 1).map(g => g.id) };
  }
  return null;
};
const at = id => season.games.findIndex(g => g.id === id);
// In the app these are the coach's own picks from earlier games, or the one fix whose page is open.
const follows = !app ? [sampleFollow()].filter(Boolean) : S.picks.filter(f => app.fix ? f.id === app.fix : at(f.triggerGame) < at(NOW))
  .map(fix => ({ fix, text: { headline: fix.head }, trigger: fix.triggerGame, games: season.games.slice(at(fix.triggerGame) + 1, at(NOW) + 1).map(g => g.id) }));

const fixed = new Map(); // corrected games, by id
function gameNow(id) {
  if (!fixed.has(id)) fixed.set(id, S.corrections.some(c => c.status === 'accepted') ? applyCorrections(raw(id), S.corrections) : raw(id));
  return fixed.get(id);
}
// The play as it now stands. A removed play falls back to the official record.
function playOf(id) {
  const g = gameNow(eventHome.get(id)), e = g.events.find(x => x.id === id);
  return { g, e: e || raw(g.id).events.find(x => x.id === id), removed: !e, link: linkOf.get(id), q: S.corrections.find(c => c.eventId === id && c.status === 'questioned') };
}

function work() {
  fixed.clear();
  const found = findClaims(seasonTonight, NOW, S.corrections);
  const g = gameNow(NOW), claims = [...found.fixes, ...(found.good ? [found.good] : [])];
  const total = {}, scoring = {};
  for (const t of [g.us, g.opp]) { scoring[t] = g.events.filter(e => e.team === t && pts(e)); total[t] = scoring[t].reduce((a, e) => a + pts(e), 0); }
  V = { found, claims, g, total, scoring, text: new Map(claims.map(c => [c.id, writeClaim(c, seasonTonight)])), groups: new Map() };
  V.follows = follows.map(x => { const v = judge(x.fix, seasonTonight, x.games, S.corrections); return { v, text: writeVerdict(v, x.fix, seasonTonight), r: compute(x.fix.measure, g, x.fix.side) }; });
  V.next = !NEXT ? [] : S.picks.map(f => { const v = judge(f, season, [NEXT], S.corrections); return { f, v, text: writeVerdict(v, f, season), r: compute(f.measure, gameNow(NEXT), f.side) }; });
}

// ---- what changed, in words ----
function snapshot() {
  return {
    claims: V.claims.map(c => ({ key: c.measure + c.kind, role: c.role, head: V.text.get(c.id).headline, m: c.measure, r: c.result, clear: c.standsOut })),
    total: { ...V.total }, follows: V.follows.map((x, i) => ({ m: follows[i].fix.measure, r: app ? { ...x.v, against: [], total: true } : x.r })), next: S.showNext ? V.next.map(n => ({ id: n.f.id, m: n.f.measure, r: n.r })) : [],
  };
}
function numberDiff(m, a, b) {
  const w = wordsFor(m), out = [];
  if (a.num !== b.num) out.push(`${w.for} ${a.num} is now ${b.num}`);
  if (a.against.length !== b.against.length) out.push(`${w.against} ${a.against.length} is now ${b.against.length}`);
  if (isShare(m) && a.total && a.den !== b.den) out.push(`chances ${a.den} is now ${b.den}`);
  if (!isShare(m) && a.den !== b.den) out.push(`${denWord(m)} ${a.den} is now ${b.den}`);
  if (!out.length && isShare(m) && valueText(m, a.value) !== valueText(m, b.value)) out.push(`the rate ${valueText(m, a.value)} is now ${valueText(m, b.value)}`);
  return out;
}
const measureName = id => MEASURES.find(x => x.id === id)?.name || 'another measure';
const plainReason = s => s.replace(/\bM\d\d\b/g, m => `"${measureName(m)}"`);
const reasonFor = m => plainReason(V.found.blocked.find(b => b.measure === m)?.reason || 'something else is stronger');
function whatChanged(a, b) {
  const out = [];
  for (const t of Object.keys(a.total)) if (a.total[t] !== b.total[t]) out.push(`Points counted for ${teamName(t)}: ${a.total[t]} is now ${b.total[t]}.`);
  for (const c of a.claims) {
    const d = b.claims.find(x => x.key === c.key);
    if (!d) { out.push(`"${c.head}" is no longer on the list. Reason: ${reasonFor(c.m)}.`); continue; }
    const n = numberDiff(c.m, c.r, d.r);
    if (n.length) out.push(`"${d.head}": ${list(n)}.`);
    if (c.clear !== d.clear) out.push(d.clear === 'clear' ? `"${d.head}" now clearly stands out.` : `"${d.head}" could now be a one-off.`);
  }
  for (const d of b.claims) if (!a.claims.some(x => x.key === d.key)) out.push(`"${d.head}" is new on the list.`);
  a.follows.forEach((x, i) => { const n = numberDiff(x.m, x.r, b.follows[i].r); if (n.length) out.push(`What you worked on: ${list(n)}.`); });
  for (const x of a.next) { const y = b.next.find(z => z.id === x.id), n = y ? numberDiff(x.m, x.r, y.r) : []; if (n.length) out.push(`Next game: ${list(n)}.`); }
  return out.length ? out : ['No number on this page used that part of the play.'];
}

// ---- pieces ----
const group = (key, g) => { V.groups.set(key, g); return key; };
function claimGroups(key, title, measure, r, role) {
  const w = wordsFor(measure, role);
  return group(key, { title, main: w.main, for: { ids: r.for, label: w.points ? 'scoring plays' : w.for }, against: { ids: r.against, label: w.against } });
}
// A pressable number. claimId adds the hooks from page/HOOKS.md.
function numberButton(key, side, num, label, claimId) {
  const hook = claimId ? ` data-claim-number="${side}" data-claim-id="${esc(claimId)}"` : '';
  return `<button class="num" data-open="${esc(key)}" data-side="${side}" data-key="n:${esc(key)}:${side}"${hook}><b>${num}</b><span>${esc(label)}</span><i aria-hidden="true"></i></button>`;
}
function numbers(key, measure, r, claimId, role) {
  const w = wordsFor(measure, role), out = { for: '', against: '' };
  if (r.for.length) out.for = numberButton(key, 'for', r.num, w.for + (w.points ? `, on ${plural(r.for.length, 'play')}` : ''), claimId);
  if (r.against.length) out.against = numberButton(key, 'against', r.against.length, w.against, claimId);
  return `<div class="nums">${w.main === 'for' ? out.for + out.against : out.against + out.for}</div>`;
}
// Shares are drawn as shares. Everything else is drawn as tonight's count next to the usual count for that many chances,
// so the bar shows the same number as the button and the sentence above it.
function compare(measure, a, b, bad) {
  return isShare(measure) ? bars(unitWords(measure), [{ label: a.label, v: a.value, t: valueText(measure, a.value) }, { label: b.label, v: b.value, t: valueText(measure, b.value) }], bad)
    : bars(countWords(measure, a.den), [{ label: a.label, v: a.num, t: String(a.num) }, { label: b.label, v: (b.value || 0) * a.den, t: String(Math.round((b.value || 0) * a.den)) }], bad);
}
function bars(unit, rows, bad) {
  const max = Math.max(...rows.map(r => r.v || 0)) || 1;
  return `<div class="bars"><p class="unit">${esc(unit)}</p>${rows.map((r, i) => `<div class="bar"><span>${esc(r.label)}</span><span class="track"><span class="fill ${i ? 'usual' : bad ? 'bad' : 'good'}" style="width:${Math.max(1, (r.v || 0) / max * 100).toFixed(1)}%"></span></span><b>${r.t}</b></div>`).join('')}</div>`;
}
function usual(c) {
  const games = seasonTonight.games.slice(0, -1);
  const rows = games.map(g => {
    const x = gameNow(g.id), r = compute(c.measure, x, c.side), w = wordsFor(c.measure, c.role), side = r[w.main].length ? w.main : w.main === 'for' ? 'against' : 'for', key = `u:${c.id}:${g.id}`;
    claimGroups(key, `${teamName(g.opp)}, ${short(g.date)}`, c.measure, r, c.role);
    const n = r[side].length, plays = wordsFor(c.measure, c.role).points && side === 'for' ? 'scoring plays' : w[side];
    return `<li><span>${short(g.date)}, ${esc(teamName(g.opp))}</span><b>${r.blocked ? 'left out' : r.value == null ? 'none' : isShare(c.measure) ? valueText(c.measure, r.value) : `${r.num} in ${r.den}`}</b>${r[side].length ? `<button class="small" data-open="${esc(key)}" data-side="${side}" data-key="n:${esc(key)}" aria-label="${n} ${esc(plays)} against ${esc(teamName(g.opp))}, see the plays">${plural(n, 'play')}</button>` : '<span></span>'}</li>`;
  });
  return `<details data-key="d:${esc(c.id)}"><summary data-key="s:${esc(c.id)}">Where your usual comes from</summary><p>${esc(isShare(c.measure) ? unitWords(c.measure) : countWords(c.measure))}, game by game.</p><ul class="games">${rows.join('')}</ul></details>`;
}
const standsText = c => c.kind === 'pattern' ? `A pattern over ${c.gameIds.length} games, not only tonight.` : c.standsOut === 'clear' ? 'This clearly stands out from your usual game.' : 'Not a clear sign yet. Watch the plays before you give it practice time.';
const pickOf = c => S.picks.find(f => f.claimId === c.id || (f.measure === c.measure && f.side === c.side));

function claimHTML(c, i) {
  const t = V.text.get(c.id), good = c.role === 'good', w = wordsFor(c.measure, c.role), r = c.result, key = claimGroups('c:' + c.id, t.headline, c.measure, r, c.role);
  const side = r[w.main].length ? w.main : w.main === 'for' ? 'against' : 'for', n = r[side].length, picked = pickOf(c), dis = S.disagree.get(c.id);
  const label = c.kind === 'pattern' ? `Last ${c.gameIds.length}` : 'Tonight';
  let pair = '';
  if (c.measure === 'M14' && r.parts) {
    const key2 = l => l.from + '>' + l.to, best = c.facts.links.slice().sort((a, b) => b.n - a.n || (key2(a) < key2(b) ? -1 : 1))[0];
    // A bare "?" may be several people, so it is never called a pair.
    if (best && best.n > 1 && best.from !== '?' && best.to !== '?' && !(isUnknown(best.from) && isUnknown(best.to))) {
      const { from, to } = best, num = no => isUnknown(no) ? 'a player we could not identify' : `number ${no}`, title = `${num(from)} to ${num(to)}`, ids = r.for.filter(id => { const e = playOf(id).e; return e.assist === from && e.player === to; });
      group('pair', { title: title[0].toUpperCase() + title.slice(1), main: 'for', for: { ids, label: 'baskets for this pair' }, against: { ids: [], label: '' } });
      pair = `<div class="pair">${assistDrawing(from, to, best.n)}<p>Your busiest pair: ${esc(who(season, US, from).trim())} to ${esc(who(season, US, to).trim())}.</p>${ids.length ? `<div class="nums">${numberButton('pair', 'for', best.n, 'baskets for this pair')}</div>` : ''}</div>`;
    }
  }
  return `<article class="claim" data-claim="${esc(c.id)}">
<div class="head">${good ? '' : `<span class="ord" aria-label="Fix ${i + 1}">${i + 1}</span>`}<h3>${esc(t.headline)}</h3></div>
<p class="body">${esc(t.body)}</p>
${numbers(key, c.measure, r, c.id, c.role)}
${c.baseline ? compare(c.measure, { label, ...r }, { label: 'Usual', value: c.baseline.value }, !good) : ''}
${c.kind === 'pattern' && r.parts?.quick ? bars(unitWords(c.measure), [['Quick', 'quick'], ['Not quick', 'slow']].map(([label, k]) => ({ label, v: r.parts[k].num / (r.parts[k].den || 1), t: valueText(c.measure, r.parts[k].num / (r.parts[k].den || 1)) })), false) : ''}
${good && !c.standsOut ? '' : `<p class="stands">${good ? (c.standsOut === 'clear' ? 'This clearly stands out from your usual game.' : 'Not a clear sign yet, but worth keeping.') : standsText(c)}</p>`}
${pair}
<p class="source">Source: official play-by-play.${c.baseline ? ` Usual is the average of your ${c.baseline.games} earlier games.` : ''}</p>
${c.baseline ? usual(c) : ''}
<div class="acts"><button class="btn main" data-open="${esc(key)}" data-side="${side}" data-key="w:${esc(c.id)}">${(REAL || app) && !V.g.links?.some(l => l.file) ? 'See ' + plural(n, 'play') : 'Watch '+plural(n, 'clip')}</button>
${good ? '' : `${picked && picked.triggerGame !== NOW ? `<button class="btn" data-do="fixpage" data-id="${esc(picked.id)}" data-key="p:${esc(c.id)}">Already working on this</button>` : `<button class="btn" data-do="pick" data-id="${esc(c.id)}" data-key="p:${esc(c.id)}" aria-pressed="${!!picked}">${picked ? 'Picked. Undo' : 'Work on this'}</button>`}`}
<button class="btn plain" data-do="disagree" data-id="${esc(c.id)}" data-key="x:${esc(c.id)}" aria-expanded="${dis === 'open'}">Disagree</button></div>
${dis === 'open' ? `<div class="why"><p>What is off?</p>${['The count is wrong', 'That is not how I saw it', 'It does not matter to us'].map((x, k) => `<button class="btn" data-do="reason" data-id="${esc(c.id)}" data-why="${x}" data-key="r${k}:${esc(c.id)}">${x}</button>`).join('')}</div>`
    : dis ? `<div class="why"><p><b>You disagree: ${esc(dis.toLowerCase())}.</b> ${dis.startsWith('The count') ? 'Open the clips and press "This one is wrong" on each bad play. Numbers change when you accept it below.' : 'Noted here. The numbers stay as counted.'}</p><button class="btn" data-do="agree" data-id="${esc(c.id)}" data-key="a:${esc(c.id)}">Take that back</button></div>` : ''}
</article>`;
}

function whyFewer(n) {
  if (n >= 3) return '';
  const before = seasonTonight.games.length - 1;
  if (before < MIN_EARLIER) return `<p class="fewer">No fixes yet. We need ${MIN_EARLIER} earlier games to know what is usual for this team, and there ${before === 1 ? 'is' : 'are'} ${before || 'none'}. The numbers above still open their plays.</p>`;
  const lead = n === 0 ? 'No fixes tonight.' : n === 1 ? 'Only one fix tonight.' : 'Only two fixes tonight.';
  return `<p class="fewer">${lead} Everything else was close to your usual game, had too few plays to judge, or repeated a fix already here.${cannotUse().length ? ' Some numbers could not be used at all; see the top of the page.' : ''} We do not pad the list.</p>`;
}
// One entry for each problem in tonight's record: what it rules out, and why.
function cannotUse() {
  const all = MEASURES.map(m => m.id), rows = (V.g.problems || []).map(p => ({ ids: all.filter(id => p.blocks?.includes(id)), text: p.text || 'The record could not be trusted' })).filter(p => p.ids.length);
  const pace = compute('M13', V.g).blocked; if (pace && !rows.some(p => p.ids.includes('M13'))) rows.push({ ids: ['M13'], text: pace });
  const byText = new Map(); for (const p of rows) byText.set(p.text, [...new Set([...(byText.get(p.text) || []), ...p.ids])]);
  return [...byText].map(([text, ids]) => ({ what: ids.length === all.length ? 'any of the numbers' : list(ids.map(id => SHORT[id])), text }));
}
const sentence = t => { const x = String(t).trim(); return x[0].toUpperCase() + x.slice(1) + (/[.!?]$/.test(x) ? '' : '.'); };
function cannotHTML() {
  const rows = cannotUse(); if (!rows.length) return '';
  return `<div class="cannot" id="cannot">${rows.map(p => `<p><b>We could not use ${esc(p.what)} in this game.</b> ${esc(sentence(p.text))}</p>`).join('')}</div>`;
}
function leftOut() {
  const b = (V.found.blocked || []).filter(x => !compute(x.measure, V.g).blocked); if (!b.length) return '';
  const name = id => { const n = measureName(id); return n[0].toUpperCase() + n.slice(1); };
  return `<details data-key="d:left"><summary data-key="s:left">What we checked and left out</summary><ul class="left">${b.map(x => `<li><b>${esc(name(x.measure))}.</b> ${esc((t => t[0].toUpperCase() + t.slice(1))(plainReason(x.reason)))}.</li>`).join('')}</ul></details>`;
}

function followHTML() {
  if (!follows.length) return '<p>No fix was picked before this game, so there is nothing to follow up. Pick one below and the next report opens with it.</p>';
  return follows.map((x, i) => `<div class="followed">${followOne(x, i)}</div>`).join('');
}
function followOne(follow, i) {
  const { v, text, r } = V.follows[i], f = follow.fix, key = claimGroups('follow' + i, 'What you worked on: ' + follow.text.headline, f.measure, r);
  return `<p class="muted">Picked after the ${esc(teamName(raw(follow.trigger).opp))} game, ${short(raw(follow.trigger).date)}. ${app ? '' : REAL ? 'No coach picked this. We did, to show how a follow-up reads.' : 'In this sample we did the picking for you.'}</p>
<h3>${esc(follow.text.headline)}</h3>${verdictHTML(text)}
${v.value == null ? '' : compare(f.measure, { label: follow.games.length > 1 ? 'Since then' : 'Tonight', ...v }, { label: 'Before', value: v.baselineValue }, /wrong|worse/.test(v.state))}
${r.blocked ? '<p class="muted">Tonight could not be counted for this.</p>' : `<p class="muted">The plays from tonight:</p>${numbers(key, f.measure, r)}`}${app ? `<button class="btn" data-do="fixpage" data-id="${esc(f.id)}" data-key="fp:${esc(f.id)}">See it game by game</button>` : ''}`;
}
// The first sentence of a verdict is the verdict; it is set larger.
const verdictHTML = t => { const i = t.indexOf('. ') + 1; return i ? `<p class="state">${esc(t.slice(0, i))}</p><p class="body">${esc(t.slice(i + 1))}</p>` : `<p class="body">${esc(t)}</p>`; };

function playRow(id, key, at, note, full) {
  const { g, e } = playOf(id), d = describe(season, g, e);
  return `<button class="play" data-open="${esc(key)}" data-side="for" data-at="${at}" data-key="q:${esc(key)}:${esc(id)}"><span><b>${esc(d.what)}</b><span>${esc(d.who)}</span><span class="muted">${g.id === NOW && !full ? '' : esc(teamName(g.opp)) + ', '}${esc(when(e, g))}</span>${note ? `<span class="note">${note}</span>` : ''}</span><i aria-hidden="true"></i></button>`;
}
function usedIn(id) {
  const c = V.claims.filter(c => c.result.for.includes(id) || c.result.against.includes(id)).map(c => c.role === 'good' ? 'the keep-doing-this number' : `fix ${V.found.fixes.indexOf(c) + 1}`);
  return c.length ? `Used in ${list(c)}` : '';
}
function questionedHTML() {
  const open = S.corrections.filter(c => c.status === 'questioned');
  const qids = open.map(c => c.eventId);
  if (qids.length) group('review', { title: 'Plays you questioned', main: 'for', for: { ids: qids, label: 'questioned plays' }, against: { ids: [], label: '' } });
  const rows = open.map((c, i) => `<li data-event-id="${esc(c.eventId)}">${playRow(c.eventId, 'review', i, `${esc(correctionWords(season, playOf(c.eventId).e, c))}. Still counted until you accept.`)}
<div class="acts two"><button class="btn main" data-act="accept" data-key="ac:${esc(c.eventId)}" aria-label="Accept the change to this play">Accept</button><button class="btn" data-act="reject" data-key="re:${esc(c.eventId)}" aria-label="Reject the change to this play">Reject</button></div></li>`).join('');
  return `<h3>Plays you questioned</h3>
<ul class="review" data-review>${rows}</ul>${open.length ? '' : '<p class="muted">None waiting. Open any clip and press "This one is wrong" to send it here.</p>'}
${S.changes.length ? `<div class="log" id="log"><h3>What changed</h3>${S.changes.map((x, i) => `<div class="change"><p><b>${esc(x.title)}</b></p><ul>${x.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>${x.undo ? `<button class="btn" data-do="undo" data-i="${i}" data-key="u:${x.key}">Undo this change</button>` : ''}</div>`).join('')}</div>` : ''}`;
}
function unsureHTML() {
  const qids = S.corrections.filter(c => c.status === 'questioned').map(c => c.eventId);
  const film = V.g.links?.length > 0, ids = !film ? [] : V.g.events.filter(e => { const l = linkOf.get(e.id); return !qids.includes(e.id) && (l ? l.status !== 'strong' : ['shot', 'ft', 'rebound', 'turnover', 'foul'].includes(e.type)); }).map(e => e.id);
  const sorted = [...ids.filter(usedIn), ...ids.filter(i => !usedIn(i))], show = S.allUnsure ? sorted : sorted.slice(0, 3);
  group('weak', { title: 'Plays with a weak or missing clip', main: 'for', for: { ids: sorted, label: 'plays to check' }, against: { ids: [], label: '' } });
  const note = id => { const l = linkOf.get(id), s = !l || l.status === 'not_found' ? 'Clip not found' : 'Weak clip match'; return s + (usedIn(id) ? '. ' + usedIn(id) : ''); };
  return `${questionedHTML()}
<h3>Weak or missing clips</h3><p>${sorted.length ? `${plural(sorted.length, 'play')} from tonight. They are in the official record, so they still count, but the film may not show them.` : film ? 'None tonight.' : REAL ? 'There is no film for this game. Every play shows its place in the official play-by-play.' : 'No film is linked to this game, so every play is drawn from the record.'}</p>
<ul class="rows">${show.map(id => `<li>${playRow(id, 'weak', sorted.indexOf(id), note(id))}</li>`).join('')}</ul>
${sorted.length > 3 ? `<button class="btn wide" data-do="all" data-key="all" aria-expanded="${S.allUnsure}">${S.allUnsure ? 'Show fewer' : `Show all ${sorted.length}`}</button>` : ''}`;
}

function countedHTML() {
  const { g, total, scoring } = V;
  const b = [g.us, g.opp].map(t => { const key = group('pts:' + t, { title: `Points counted for ${teamName(t)}`, main: 'for', for: { ids: scoring[t].map(e => e.id), label: 'scoring plays' }, against: { ids: [], label: '' } }); return scoring[t].length ? numberButton(key, 'for', total[t], teamName(t)) : ''; }).join('');
  const off = [g.us, g.opp].filter(t => total[t] !== g.final[t]);
  return `<p class="muted">Points counted from the plays</p><div class="nums">${b}</div><p class="${off.length ? 'differs' : 'muted'}" id="official">${off.length ? `${list(off.map(t => `${esc(teamName(t))} is ${total[t]} by our count and ${esc(g.final[t])} officially`))}. The official score does not change. ${S.corrections.some(c => c.status === 'accepted') ? 'Check the corrected plays.' : 'Some plays are missing or wrong in the record.'}` : g.scoringOnly ? 'Same as the scoreboard at the end.' : 'Same as the official score.'}</p>`;
}

const PLACE = { rim: 'Layups', mid: 'Other twos', three: 'Threes', ft: 'Free throws' };
const place = k => V.g.scoringOnly && k === 'mid' ? 'Twos' : PLACE[k];
function scoreHTML() {
  const s = scoreStory(V.g); if (!s) return '';
  const us = teamName(V.g.us), them = teamName(V.g.opp);
  return `<h2>Where the points came from</h2><p class="body">${esc(s.text)}</p><ul class="places">${s.parts.map(p => {
    const key = group('score:' + p.kind, { title: place(p.kind) + ' made', main: 'for', for: { ids: p.us.ids, label: `made by ${us}` }, against: { ids: p.them.ids, label: `made by ${them}` } });
    const row = `<span><b>${place(p.kind)}</b><span class="muted">${V.g.scoringOnly ? `${p.us.made} made. ${esc(them)} ${p.them.made} made` : `${p.us.made} of ${p.us.tries}. ${esc(them)} ${p.them.made} of ${p.them.tries}`}</span></span><strong class="${p.diff < 0 ? 'down' : ''}">${p.diff > 0 ? '+' + p.diff : p.diff < 0 ? '\u2212' + -p.diff : 'Even'}</strong>`;
    return `<li>${p.us.ids.length || p.them.ids.length ? `<button class="play" data-score="${p.kind}" data-open="${esc(key)}" data-side="${p.us.ids.length ? 'for' : 'against'}" data-key="n:${key}">${row}<i aria-hidden="true"></i></button>` : `<div class="play none" data-score="${p.kind}">${row}</div>`}</li>`;
  }).join('')}</ul><p class="muted">Points ahead or behind, by kind of shot. ${s.parts.length === 3 ? 'They' : 'The four'} add up to the final margin.</p>`;
}

const fixes = n => `${n} fix${n === 1 ? '' : 'es'}`;
const tonightPicks = () => S.picks.filter(f => f.triggerGame === NOW);
// Every scoring play in order, with the running score. Used when the record holds nothing else.
function scoresHTML() {
  const n = { [US]: 0, [V.g.opp]: 0 }, ids = V.g.events.filter(pts).map(e => e.id);
  group('scores', { title: 'Every score, in order', main: 'for', for: { ids, label: 'scoring plays' }, against: { ids: [], label: '' } });
  return `<h2>Every score, in order</h2><p>This game's list holds only the scoring plays, so there are no fixes. Press one to watch it.</p><ul class="rows">${ids.map((id, i) => { const e = playOf(id).e; n[e.team] += pts(e); return `<li>${playRow(id, 'scores', i, `${esc(teamName(US))} ${n[US]}, ${esc(teamName(V.g.opp))} ${n[V.g.opp]}`)}</li>`; }).join('')}</ul>`;
}
function planHTML() {
  const n = tonightPicks().length;
  if (app) return `${n ? '<button class="btn plain" data-do="sheet" data-key="sheet">Make a practice sheet</button>' : ''}<div class="bar-in"><p><b>${n ? fixes(n) + ' picked' : 'No fix picked yet'}</b><span>${!app.next ? 'This is the last game we have' : n ? 'Next: see if it changed' : 'Press "Work on this" on a fix'}</span></p><button class="btn main" data-do="next" data-key="next"${app.next ? '' : ' disabled'}>Next game</button></div>`;
  return `<div class="bar-in"><p><b>${n ? fixes(n) + ' picked' : 'No fix picked yet'}</b><span>${n ? (S.showNext ? 'Next game is below' : 'Then see how the next game went') : 'Press "Work on this" on a fix'}</span></p><button class="btn main" data-do="next" data-key="next"${n && NEXT ? '' : ' disabled'}>Skip to next game</button></div>`;
}
function picksHTML() {
  if (!tonightPicks().length) return '';
  return `<h2>Your practice plan</h2>${tonightPicks().map(f => `<div class="picked"><h3>${esc(f.head)}</h3><p id="pr-${esc(f.id)}">Did you practise it?</p><div class="seg" role="group" aria-labelledby="pr-${esc(f.id)}">${[['yes', 'Yes'], ['no', 'No'], ['unknown', 'Not sure']].map(([v, l]) => `<button data-do="practised" data-id="${esc(f.id)}" data-v="${v}" data-key="pr:${esc(f.id)}:${v}" aria-pressed="${f.practised === v}">${l}</button>`).join('')}</div></div>`).join('')}`;
}
function practiceHTML() {
  if (!S.practice.length) return '';
  group('practice', { title: 'Practice list', main: 'for', for: { ids: S.practice, label: 'plays for practice' }, against: { ids: [], label: '' } });
  return `<h2>Practice list</h2><p>${plural(S.practice.length, 'play')} to show the team.</p><ul class="rows">${S.practice.map((id, i) => `<li>${playRow(id, 'practice', i, '')}<button class="small" data-do="unlist" data-id="${esc(id)}" data-key="ul:${esc(id)}">Remove from list</button></li>`).join('')}</ul>`;
}
function nextHTML() {
  if (!NEXT || !S.showNext || !S.picks.length) return '';
  const g = raw(NEXT);
  return `<h2 tabindex="-1" id="next-h">Next game: ${esc(teamName(g.opp))}</h2><p class="muted">${nice(g.date)}. ${esc(homeRow(g))}.${REAL ? '' : ' Invented, like the rest.'}</p>${V.next.map(({ f, v, text, r }) => {
    const key = claimGroups('nx:' + f.id, `Next game: ${f.head}`, f.measure, r);
    return `<article class="claim"><h3>${esc(f.head)}</h3><div data-verdict="${esc(f.id)}">${verdictHTML(text)}</div>${v.value == null ? '' : compare(f.measure, { label: 'Next game', ...v }, { label: 'Before', value: v.baselineValue }, /wrong|worse/.test(v.state))}${numbers(key, f.measure, r)}</article>`;
  }).join('')}`;
}

// ---- one fix, game by game (app only) ----
function fixPageHTML() {
  const x = follows[0]; if (!x) return '<h1>This fix is no longer picked</h1>';
  const { v, text } = V.follows[0], f = x.fix, w = wordsFor(f.measure), from = raw(x.trigger);
  const part = r => f.part ? r.parts?.[f.part] : r, rate = r => { const p = part(r); return p && p.den ? p.num / p.den : null; };
  const rows = x.games.map(id => ({ g: raw(id), r: compute(f.measure, gameNow(id), f.side) })), max = Math.max(f.baseline.value || 0, ...rows.map(o => o.r.blocked ? 0 : rate(o.r) || 0)) || 1;
  const wide = n => (Math.max(0, n) / max * 100).toFixed(1);
  const items = rows.map(({ g, r }) => {
    const key = claimGroups('fx:' + g.id, `${teamName(g.opp)}, ${short(g.date)}`, f.measure, r), side = r[w.main].length ? w.main : w.main === 'for' ? 'against' : 'for', n = r[side].length, val = r.blocked ? null : rate(r);
    const worse = val != null && f.baseline.value != null && ((f.part ? 'down' : f.badDirection) === 'down' ? val < f.baseline.value : val > f.baseline.value);
    return `<li data-game="${esc(g.id)}"><div class="fr"><span><b>${esc(teamName(g.opp))}</b><span class="muted">${short(g.date)}. ${g.final[US] > g.final[g.opp] ? 'Won' : 'Lost'} ${g.final[US]}-${g.final[g.opp]}</span></span><strong>${val == null ? 'Not counted' : valueText(f.measure, val)}</strong></div>
${val == null ? '' : `<div class="since"><span class="fill ${worse ? 'bad' : 'good'}" style="width:${wide(val)}%"></span>${f.baseline.value ? `<i style="left:${wide(f.baseline.value)}%"></i>` : ''}</div>`}
<div class="acts">${n ? `<button class="small" data-open="${esc(key)}" data-side="${side}" data-key="n:${esc(key)}">See ${n === 1 ? 'the play' : `the ${n} plays`}</button>` : ''}<button class="small" data-do="opengame" data-id="${esc(g.id)}" data-key="og:${esc(g.id)}">Open report</button></div></li>`;
  }).join('');
  const asked = `<p id="pr-fix"><b>Did you practise it?</b></p><div class="seg" role="group" aria-labelledby="pr-fix">${[['yes', 'Yes'], ['no', 'No'], ['unknown', 'Not sure']].map(([k, l]) => `<button data-do="practised" data-id="${esc(f.id)}" data-v="${k}" data-key="pr:${k}" aria-pressed="${f.practised === k}">${l}</button>`).join('')}</div>`;
  return `<p class="date">Picked after the ${esc(teamName(from.opp))} game, ${short(from.date)}</p><h1 class="long">${esc(f.head)}</h1>
${rows.length ? `<div class="verdict" data-verdict="${esc(f.id)}">${verdictHTML(text)}</div>${v.value == null ? '' : compare(f.measure, { label: 'Since then', ...v }, { label: 'Before', value: v.baselineValue }, /wrong|worse/.test(v.state))}
${asked}
<h2>Game by game</h2><p class="muted">${esc(unitWords(f.measure))}. The line marks ${valueText(f.measure, f.baseline.value)}, your usual before you picked this.</p><ul class="fixgames">${items}</ul>` : `<p class="body">No game has been played since you picked this. The next report will open with it.</p>${asked}`}
<button class="btn plain" data-do="drop" data-id="${esc(f.id)}" data-key="drop">Stop following this</button>`;
}

// ---- the practice sheet: every fix being worked on, plays to show, and room for the coach's own drill (app only) ----
function sheetHTML() {
  const g = raw(NOW);
  const one = (f, i) => {
    const from = gameNow(f.triggerGame), r = compute(f.measure, from, f.side), w = wordsFor(f.measure), side = r[w.main].length ? w.main : w.main === 'for' ? 'against' : 'for';
    const first = r[side].filter(id => { const e = playOf(id).e; return e.type !== 'ft' || e.n === 1; }); // one line for each trip to the line
    const ids = [...first.filter(id => S.practice.includes(id)), ...first.filter(id => !S.practice.includes(id))].slice(0, 4), key = 'sh' + i;
    group(key, { title: f.head, main: 'for', for: { ids, label: 'plays to show' }, against: { ids: [], label: '' } });
    const since = season.games.slice(at(f.triggerGame) + 1, at(NOW) + 1), v = judge(f, seasonTonight, since.map(x => x.id), S.corrections), text = writeVerdict(v, f, seasonTonight).replace(/ (We do not know if|You said) this was (not )?practised\.$/, '');
    return `<article class="claim" data-sheet="${esc(f.id)}"><div class="head"><span class="ord">${i + 1}</span><h3>${esc(f.head)}</h3></div>
<p class="body">${since.length ? esc(text) : `Picked after the ${esc(teamName(from.opp))} game, ${short(from.date)}. ${countIn(f.measure, r)}`}</p>
${ids.length ? `<p class="muted">Plays to show the team</p><ul class="rows">${ids.map((id, k) => `<li>${playRow(id, key, k, '', true)}</li>`).join('')}</ul>` : ''}
<label for="note-${i}">Your drill</label><textarea placeholder=" " id="note-${i}" data-note="${esc(f.id)}" rows="3" maxlength="600">${esc(f.note || '')}</textarea><div class="lines-out" aria-hidden="true"></div></article>`;
  };
  const used = S.picks.length ? S.picks.map(one).join('') : '<p class="body">Nothing to practise yet. Open a report and press "Work on this" on a fix.</p>';
  return `<p class="date">${esc(teamName(US))}, after the ${esc(teamName(g.opp))} game, ${short(g.date)}</p><h1 class="long">Practice sheet</h1>${used}${practiceHTML().replace('Practice list', 'Also on your practice list')}
${S.picks.length ? '<div class="acts noprint"><button class="btn main" data-do="print" data-key="print">Print</button></div><p class="muted noprint">If nothing happens, use Print in your browser menu.</p>' : ''}`;
}
const countIn = (m, r) => isShare(m) ? `${unitWords(m)}: ${valueText(m, r.value)}.` : `${countWords(m, r.den)}: ${r.num}.`;

// ---- draw the page ----
const main = $('#main');
function shell() {
  if (app?.sheet) { main.innerHTML = '<section id="s-sheet"></section>'; return; }
  if (app?.fix) { main.innerHTML = '<section id="s-fixpage"></section><section id="s-unsure"></section>'; return; }
  main.innerHTML = `<section id="s-top"></section><section id="s-score"></section><section id="s-follow"></section><section id="s-fix"></section><section id="s-good"></section><section id="s-unsure"></section><section id="s-practice" hidden></section><section id="s-plan" hidden></section><div id="bar" aria-label="Fixes picked" role="group"></div><section id="s-next" hidden></section>
${REAL || app ? '' : `<section id="s-try"><h2>Try a bad clip</h2><p>This sample has no film, so clips never fail by themselves. Press one to see what happens when they do.</p><div class="acts">${[['slow', 'Slow clip'], ['missing', 'Missing clip'], ['expired', 'Expired clip']].map(([k, l]) => `<button class="btn" data-do="try" data-v="${k}" data-key="t:${k}">${l}</button>`).join('')}</div></section>`}
<footer><p>${REAL ? esc(REAL.foot) : 'Made from invented games. No real team, player or film.'} ${app ? 'Picks and corrections are kept on this phone or computer only.' : 'Picks and corrections are kept until you close or reload this page.'}</p></footer>`;
}
function put(id, html) {
  const n = $(id), openKeys = [...n.querySelectorAll('details[open]')].map(d => d.dataset.key);
  n.innerHTML = html; if (n.tagName === 'SECTION') n.hidden = !html;
  for (const d of n.querySelectorAll('details')) if (openKeys.includes(d.dataset.key)) d.open = true;
}
const byKey = k => k && [...document.querySelectorAll('#main [data-key]')].find(n => n.dataset.key === k);
function render() {
  const had = document.activeElement?.closest?.('#main [data-key]')?.dataset.key, g = V.g;
  app?.save();
  if (app?.sheet) { put('#s-sheet', sheetHTML()); if (had && document.activeElement === document.body) byKey(had)?.focus({ preventScroll: true }); return; }
  if (app?.fix) { put('#s-fixpage', fixPageHTML()); put('#s-unsure', S.corrections.length ? questionedHTML() : ''); if (had && document.activeElement === document.body) byKey(had)?.focus({ preventScroll: true }); return; }
  const [a, b] = [g.final[g.us], g.final[g.opp]], found = V.found.fixes;
  put('#s-top', `<p class="date">${nice(g.date)}</p><h1>${esc(teamName(g.us))}&nbsp;${esc(a)}, ${esc(teamName(g.opp))}&nbsp;${esc(b)}</h1>${countedHTML()}${g.scoringOnly ? '' : cannotHTML()}`);
  put('#s-score', scoreHTML());
  if (g.scoringOnly) { put('#s-fix', scoresHTML()); put('#s-unsure', `<h2>We are not sure</h2>${unsureHTML()}`); put('#s-practice', practiceHTML()); for (const k of ['#s-follow', '#s-good', '#bar']) $(k).hidden = true; if (had && document.activeElement === document.body) byKey(had)?.focus({ preventScroll: true }); return; }
  put('#s-follow', `<h2>What you worked on</h2>${followHTML()}`);
  put('#s-fix', `<h2>Fix these</h2>${found.map(claimHTML).join('')}${whyFewer(found.length)}${leftOut()}`);
  put('#s-good', `<h2>Keep doing this</h2>${V.found.good ? claimHTML(V.found.good) : '<p>Nothing stood out as better than your usual game tonight.</p>'}`);
  put('#s-unsure', `<h2>We are not sure</h2>${unsureHTML()}`);
  put('#s-practice', practiceHTML()); put('#s-plan', picksHTML()); put('#bar', planHTML()); put('#s-next', nextHTML());
  $('#bar').classList.toggle('stick', tonightPicks().length > 0 && !S.showNext);
  if (had && document.activeElement === document.body) byKey(had)?.focus({ preventScroll: true });
}
const say = t => { const n = $('#say'); n.textContent = ''; setTimeout(() => { n.textContent = t; }, 30); };
const refresh = () => { work(); render(); };

// ---- corrections ----
function question(eventId, choice) {
  let c = S.corrections.find(x => x.eventId === eventId && x.status === 'questioned');
  const e = playOf(eventId).e, field = choice?.field || 'deleted', to = choice ? choice.to : true;
  if (!c) { c = { id: 'k' + (++S.seq), eventId, by: 'coach', status: 'questioned' }; S.corrections.push(c); }
  Object.assign(c, { field, from: field === 'deleted' ? false : e[field] ?? null, to });
  refresh(); return c;
}
function settle(eventId, status) {
  const c = S.corrections.find(x => x.eventId === eventId && x.status === 'questioned'); if (!c) return;
  const { g, e } = playOf(eventId), d = describe(season, g, e), title = `${d.what}, ${when(e, g)}${g.id === NOW && !app ? '' : ', ' + teamName(g.opp) + ' game'}`;
  // It counts from the moment it is accepted, so it goes to the end of the list.
  S.corrections = [...S.corrections.filter(x => x !== c), c];
  if (status === 'rejected') {
    c.status = status; S.changes.unshift({ key: c.id, title: `Rejected: ${title}`, lines: ['The play stays as recorded. No number changed.'] });
    refresh(); say('Rejected. No number changed.');
  } else change(c, `Accepted: ${title}. ${correctionWords(season, e, c)}.`, true);
  (byKey('u:' + c.id) || $('#log'))?.scrollIntoView({ block: 'nearest' });
  const nextBtn = $('[data-review] [data-act="accept"]') || byKey('u:' + c.id); nextBtn?.focus({ preventScroll: true });
}
function change(c, title, undo) {
  const before = snapshot(); c.status = 'accepted'; work(); const lines = whatChanged(before, snapshot());
  const off = Object.keys(V.total).filter(t => V.total[t] !== V.g.final[t]);
  if (off.length) lines.push(`Our count no longer matches the official score. ${list(off.map(t => `${teamName(t)}: ${V.total[t]} counted, ${V.g.final[t]} official`))}.`);
  S.changes.unshift({ key: c.id, title, lines, undo: undo ? c.id : null }); render(); say('Accepted. ' + lines.join(' '));
}

// ---- presses ----
desk = {
  season, playOf, group: k => V.groups.get(k), question, now: NOW, gameName: g => `${teamName(g.opp)}, ${short(g.date)}`,
  takeBack: id => { S.corrections = S.corrections.filter(c => !(c.eventId === id && c.status === 'questioned')); refresh(); },
  listed: id => S.practice.includes(id),
  toggleList: id => { S.practice = S.practice.includes(id) ? S.practice.filter(x => x !== id) : [...S.practice, id]; render(); },
  focusBack: k => byKey(k)?.focus({ preventScroll: true }), say,
};
openPlayer();
const acts = {
  opengame(b) { app.go('g', b.dataset.id); },
  pick(b) {
    const c = V.claims.find(x => x.id === b.dataset.id), f = pickOf(c);
    if (f) S.picks = S.picks.filter(x => x !== f);
    else S.picks.push({ ...pickFix(c, { ...seasonTonight, games: seasonTonight.games.map(g => gameNow(g.id)) }, NOW, 'coach', new Date().toISOString()), practised: 'unknown', head: V.text.get(c.id).headline });
    if (!S.picks.length) S.showNext = false;
    refresh(); say(`${S.picks.length} picked`);
  },
  disagree(b) { const id = b.dataset.id; S.disagree.get(id) === 'open' ? S.disagree.delete(id) : S.disagree.set(id, 'open'); render(); },
  reason(b) { S.disagree.set(b.dataset.id, b.dataset.why); render(); byKey('a:' + b.dataset.id)?.focus({ preventScroll: true }); },
  agree(b) { S.disagree.delete(b.dataset.id); render(); byKey('x:' + b.dataset.id)?.focus({ preventScroll: true }); },
  practised(b) { S.picks.find(f => f.id === b.dataset.id).practised = b.dataset.v; refresh(); },
  fixpage(b) { app.go('f', b.dataset.id); },
  print() { print(); },
  sheet() { app.go('s'); },
  drop(b) { S.picks = S.picks.filter(x => x.id !== b.dataset.id); app.save(); app.go('t'); },
  next() { if (app) return app.go('next'); S.showNext = true; refresh(); const h = $('#next-h'); h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'start' }); },
  all() { S.allUnsure = !S.allUnsure; render(); },
  unlist(b) { S.practice = S.practice.filter(x => x !== b.dataset.id); render(); },
  undo(b) {
    const x = S.changes[+b.dataset.i], c = S.corrections.find(k => k.id === x.undo), back = { id: 'k' + (++S.seq), eventId: c.eventId, field: c.field, from: c.to, to: c.from, by: 'coach', status: 'questioned' };
    x.undo = null; S.corrections.push(back); change(back, 'Undone. The play is back as it was.', false); $('#log').scrollIntoView({ block: 'nearest' });
  },
  try(b) { const c = V.claims[0], key = c ? 'c:' + c.id : 'pts:' + US, g = V.groups.get(key); player.open(key, g[g.main].ids.length ? g.main : g.main === 'for' ? 'against' : 'for', 0, b.dataset.key, b.dataset.v); },
};
main.addEventListener('input', ev => { const f = S.picks.find(x => x.id === ev.target.dataset.note); if (f) { f.note = ev.target.value; app.save(); } });
main.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.open) player.open(b.dataset.open, b.dataset.side, +b.dataset.at || 0, b.dataset.key);
  else if (b.dataset.act) settle(b.closest('[data-event-id]').dataset.eventId, b.dataset.act === 'accept' ? 'accepted' : 'rejected');
  else if (b.dataset.do) acts[b.dataset.do](b);
});

shell(); refresh();
return { state: () => JSON.parse(JSON.stringify({ claims: V.claims, corrections: S.corrections })) };
}
export const emptyStore = () => ({ corrections: [], picks: [], disagree: new Map(), practice: [], changes: [], seq: 0 });
