// Reads a Sidearm box score page into the shared game shape. Rules: shapes/SHAPES.md, "Reader" and the version 2 clarifications.
// Pure: no network, no DOM, no clock, never throws. Everything it changes is listed in report.repairs, everything it cannot trust in report.problems.
import { readTables, tidy } from './html.mjs';
import { matcher, flat } from './names.mjs';

export const TOTALS = ['points', 'fga', 'tpa', 'fta', 'to', 'stl', 'oreb', 'dreb'];
const ALL = Array.from({ length: 17 }, (_, i) => 'M' + String(i + 1).padStart(2, '0'));
const BLOCKS = {
  points: ALL, fga: ['M02', 'M03', 'M04', 'M05'], tpa: ['M02', 'M03', 'M05'], fta: ['M04', 'M17'], to: ['M06', 'M07', 'M08'], stl: ['M07'],
  oreb: ['M09', 'M10', 'M11'], dreb: ['M09', 'M10', 'M11'], fgm: ['M05', 'M14'], tpm: ['M05'], ast: ['M14'],
};
const SAY = { points: 'points', fga: 'shots', tpa: 'threes tried', fta: 'free throws', to: 'turnovers', stl: 'steals', oreb: 'offensive rebounds', dreb: 'defensive rebounds',
  fgm: 'baskets made', tpm: 'threes made', ast: 'assists' };
const NEAR = 60;   // how many lines away a partner line may be
const LEAN = 50;   // M15 is blocked when more than 1 play in 50 is by someone off the court

const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const list = (a, most = 40) => a.slice(0, most).join('; ') + (a.length > most ? `; and ${a.length - most} more` : '');
const hash = s => { let a = 0x811c9dc5, b = 0x9e3779b9; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13) } return (a >>> 0).toString(36) + (b >>> 0).toString(36) };

class Unreadable extends Error { constructor(code, text) { super(text); this.code = code } }
const stop = (code, text) => { throw new Unreadable(code, text) };

export function readSidearm(html, options) {
  try { return read(html, options || {}) } catch (e) {
    const problem = { code: e instanceof Unreadable ? e.code : 'unreadable', text: e instanceof Unreadable ? e.message : 'This page could not be read as a Sidearm box score.', blocks: ALL.slice() };
    return { game: null, teams: {}, report: { ok: false, checks: [], repairs: [], problems: [problem] } };
  }
}

// "womens", "mens" or "": what the address or page heading says, never a guess.
export function sportOf(page, url = '') {
  for (const s of [url, page.address, page.title, page.kind]) {
    if (/women'?s[-\s]?basketball|\bwbball\b|\bwbkb\b/i.test(s)) return 'womens';
    if (/\bmen'?s[-\s]?basketball|\bmbball\b|\bmbkb\b/i.test(s)) return 'mens';
  }
  return '';
}

/* ---------- the box score part of the page ---------- */
const headOf = t => t.rows.find(r => r.part === 'head') || t.rows.find(r => r.cells.length && r.cells.every(c => c.th));
const bodyOf = t => { const h = headOf(t); return t.rows.filter(r => r !== h && r.part === 'body' && r.cells.length) };
const without = (c, bad) => tidy(c.pieces.filter(p => !bad.test(p.cls)).map(p => p.text).join(''));
const only = (c, good) => tidy(c.pieces.filter(p => good.test(p.cls)).map(p => p.text).join(''));
const column = (head, re) => head?.cells.find(c => re.test(c.text))?.col ?? -1;
const cellAt = (row, label, col) => row.cells.find(c => c.label && label.test(c.label)) || (col >= 0 ? row.cells.find(c => c.col === col) : undefined);
const whole = s => /^\d{1,3}$/.test(s) ? +s : null;
const pair = s => { const m = /^(\d{1,3})\s*[-–/]\s*(\d{1,3})$/.exec(s); return m ? [+m[1], +m[2]] : [null, null] };
const cutScore = s => { const m = /^(.*\S)\s+(\d{1,3})$/.exec(s); return m ? { name: m[1], score: +m[2] } : { name: s, score: null } };

function lineScore(tables) {
  for (const t of tables) {
    const head = headOf(t), rows = bodyOf(t);
    if (!head || rows.length !== 2 || /play-by-play/i.test(t.cls) || !/^team$/i.test(head.cells[0].text)) continue;
    const total = column(head, /^(total|total f|final|f|t)$/i);
    if (total < 0 || !/score by/i.test(t.caption)) continue;
    return rows.map(r => {
      const c = r.cells[0], small = /winner|sr-only/i, wide = only(c, /hide-on-small/i), brief = only(c, /hide-on-medium(?!-down)/i);
      return { name: wide || without(c, /winner|sr-only|hide-on-medium(?!-down)/i) || without(c, small), brief, final: whole(r.cells.find(x => x.col === total)?.text ?? '') };
    });
  }
  return null;
}

function playerTables(tables) {
  const out = [];
  for (const t of tables) {
    const head = headOf(t);
    if (!head || /play-by-play/i.test(t.cls) || column(head, /^player$/i) < 0 || column(head, /^fg$/i) < 0 || column(head, /^(3pt|3fg|3p)$/i) < 0 || column(head, /^pts$/i) < 0) continue;
    out.push({ t, head, ...cutScore(t.caption) });
  }
  return out;
}

function readBox({ t, head }) {
  const at = { no: column(head, /^(#+|no\.?)$/i), name: column(head, /^player$/i), gs: column(head, /^gs$/i), fg: column(head, /^fg$/i), tp: column(head, /^(3pt|3fg|3p)$/i), ft: column(head, /^ft$/i),
    reb: column(head, /^o?re?b?\s*-\s*dre?b?$|^orb-drb$|^off-def$/i), ast: column(head, /^(a|ast)$/i), to: column(head, /^to$/i), stl: column(head, /^(stl|st)$/i), pts: column(head, /^pts$/i) };
  const get = (r, label, col) => cellAt(r, label, col)?.text ?? '';
  const figures = r => {
    const [fgm, fga] = pair(get(r, /^fg$/i, at.fg)), [tpm, tpa] = pair(get(r, /^(3pt|3fg|3p)$/i, at.tp)), [ftm, fta] = pair(get(r, /^ft$/i, at.ft)), [oreb, dreb] = pair(get(r, /^(orb-drb|oreb-dreb|off-def)$/i, at.reb));
    return { points: whole(get(r, /^pts$/i, at.pts)), fga, tpa, fta, fgm, tpm, ftm, oreb, dreb, to: whole(get(r, /^to$/i, at.to)), stl: whole(get(r, /^(stl|st)$/i, at.stl)), ast: whole(get(r, /^(a|ast)$/i, at.ast)) };
  };
  const players = [], rows = [];
  let total = null;
  for (const r of t.rows) {
    if (r === head || !r.cells.length || r.part === 'head') continue;
    const cell = cellAt(r, /^player$/i, at.name);
    let name = cell ? without(cell, /mobile-jersey/i) : '', no = tidy(at.no >= 0 ? r.cells.find(c => c.col === at.no)?.text ?? '' : cell ? only(cell, /mobile-jersey/i) : '').replace(/^#/, '');
    if (r.part === 'foot' || /^totals?$/i.test(name)) { total ||= figures(r); continue }
    if (!name) continue;
    rows.push(figures(r));
    if (/^(tm|team)$/i.test(name) || /^(tm|team)$/i.test(no)) continue;
    if (no && name.startsWith(no + ' ')) name = name.slice(no.length + 1);
    players.push({ no, name, starter: at.gs >= 0 && /^(\*|x|1|gs|yes)$/i.test(r.cells.find(c => c.col === at.gs)?.text ?? '') });
  }
  let summed = false;
  if (!total && rows.length) { summed = true; total = {}; for (const k of Object.keys(rows[0])) total[k] = rows.some(r => r[k] === null) ? null : rows.reduce((s, r) => s + r[k], 0) }
  return { players, total: total || figures({ cells: [] }), summed };
}

/* ---------- the play-by-play part ---------- */
const SHOT = { '3PTR': 'three', '3PT': 'three', '3-PTR': 'three', THREE: 'three', LAYUP: 'layup', DUNK: 'dunk', JUMPER: 'jumper', TIPIN: 'tip', 'TIP-IN': 'tip', 'TIP IN': 'tip' };
const TAG = /\s*\(([^()]{0,40})\)$/;

function readLine(text) {
  let s = text, m;
  for (let i = 0; i < 6 && (m = TAG.exec(s.slice(-60))) && /paint|fast\s*break|chance|turnover/i.test(m[1]); i++) s = s.slice(0, s.length - m[0].length);
  const by = s.search(/\sby(\s|$)/i), what = tidy(by < 0 ? s : s.slice(0, by)).toUpperCase(), who = by < 0 ? '' : tidy(s.slice(by + 3));
  const team = /^(team|tm)?$/i.test(who), out = { who: team ? null : who, what, text };
  if ((m = /^(GOOD|MADE|MISS|MISSED) (.{1,30})$/.exec(what))) {
    const made = m[1] === 'GOOD' || m[1] === 'MADE';
    if (m[2] === 'FT' || m[2] === 'FREE THROW') return { ...out, type: 'ft', made };
    return { ...out, type: 'shot', made, kind: SHOT[m[2]] || 'jumper', odd: !Object.hasOwn(SHOT, m[2]) };
  }
  if (/^REBOUND DEAD/.test(what)) return { ...out, type: 'dead' };
  if (/^REBOUND (OFF|DEF)/.test(what)) return { ...out, type: 'rebound', off: what.startsWith('REBOUND OFF') };
  if (/^SUB(STITUTION)? (IN|OUT)$/.test(what)) return { ...out, type: 'sub', in: what.endsWith('IN') };
  for (const [re, type] of [[/^TURNOVER\b/, 'turnover'], [/^FOUL\b/, 'foul'], [/^TIMEOUT\b/, 'timeout'], [/^ASSIST$/, 'assist'], [/^STEAL$/, 'steal'], [/^BLOCK$/, 'block']]) if (re.test(what)) return { ...out, type };
  return { ...out, type: 'unknown' };
}

const seconds = s => { const m = /^(\d{0,2}):(\d{2})(?:\.\d+)?$/.exec(s); return m && +m[2] < 60 ? +m[1] * 60 + +m[2] : null };

// Marks the fewest timed lines possible as wrong, so that the clock never runs backwards.
function wrongClocks(lines, most) {
  const timed = lines.filter(l => l.sec !== null && l.sec <= most), tails = [], back = new Array(timed.length);
  timed.forEach((l, i) => {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (timed[tails[mid]].sec >= l.sec) lo = mid + 1; else hi = mid }
    back[i] = lo ? tails[lo - 1] : -1; tails[lo] = i;
  });
  const good = new Set();
  for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = back[i]) good.add(timed[i]);
  return lines.filter(l => l.sec !== null && !good.has(l));
}

const code = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^A-Z0-9&-]/g, '').slice(0, 12);
const sameTeam = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^\s*(#|no\.\s*)\d+\s+/, '').replace(/\bstate\b/g, 'st').replace(/[^\p{L}\p{N}]/gu, '');

function read(html, { url, us, readAt } = {}) {
  if (typeof html !== 'string' || !html.trim()) stop('not_a_page', 'There is no page to read.');
  url = typeof url === 'string' ? url : '';
  const repairs = [], problems = [];
  const problem = (c, text, blocks = []) => problems.push({ code: c, text, blocks: blocks.slice() });
  const page = readTables(html), sport = sportOf(page, url);
  const boxes = playerTables(page.tables);
  if (boxes.length < 2) stop('no_box_score', 'This page has no Sidearm basketball box score for two teams.');
  const sheets = page.tables.filter(t => (/(^|\s)play-by-play(\s|$)/i.test(t.cls) || /^play.by.play/i.test(t.caption)) && bodyOf(t).length);
  if (!sheets.length) stop('no_plays', 'This page has a box score but no play-by-play.');

  // Teams. Away is the first column of the plays, home the second.
  let line = lineScore(page.tables);
  if (!line) {
    line = boxes.slice(0, 2).map(b => ({ name: b.name, brief: '', final: b.score }));
    repairs.push('No score by period table was found, so team names and the final score come from the box score headings');
  }
  const places = sheets.map(t => {
    const h = headOf(t), a = column(h, /away team score/i), b = column(h, /home team score/i);
    const cols = a > 0 && b > 0 ? [a - 1, b + 1] : [1, 5];
    return { cols, heads: cols.map(c => h?.cells.find(x => x.col === c)?.text ?? '') };
  });
  const is = (t, s) => !!sameTeam(s) && [t.brief, t.name].some(n => sameTeam(n) === sameTeam(s));
  const swapped = heads => !is(line[0], heads[0]) && !is(line[1], heads[1]) && is(line[0], heads[1]) && is(line[1], heads[0]);
  if (swapped(places[0].heads)) { line.reverse(); repairs.push('The score table lists the teams in the other order from the plays. The first column of the plays was taken as the away team') }
  line.forEach((t, i) => { t.brief ||= places[0].heads[i] });
  const codes = line.map((t, i) => code(t.brief) || code(t.name).slice(0, 6) || (i ? 'HOME' : 'AWAY'));
  if (codes[0] === codes[1]) { codes[1] += '2'; repairs.push(`Both teams have the short name ${codes[0]}, so the home team is called ${codes[1]}`) }
  const [away, home] = codes, other = t => t === away ? home : away;
  if (line.some(t => t.final === null)) stop('no_score', 'The final score could not be read from this page.');

  // Whole-game box tables: by team name, else by order.
  const firsts = line.map(t => boxes.find(b => is(t, b.name)));
  const chosen = firsts[0] && firsts[1] && firsts[0] !== firsts[1] ? firsts : boxes.slice(0, 2);
  if (chosen !== firsts) repairs.push('The box score headings do not match the team names, so the first box score was taken as the away team');

  // Which team is ours?
  const asked = typeof us === 'string' ? us.trim() : '';
  let side = /^(home|away)$/i.test(asked) ? (asked.toLowerCase() === 'home' ? 1 : 0) : null;
  if (side === null) {
    const hits = [0, 1].filter(i => is(line[i], asked) || (sameTeam(asked) && [chosen[i].name, codes[i]].some(n => sameTeam(n) === sameTeam(asked))));
    if (hits.length !== 1) stop('unknown_team', `${asked ? `"${asked.slice(0, 80)}" is not one of the two teams` : 'No team was chosen'}. This page has ${line[0].name} (away) and ${line[1].name} (home).`);
    side = hits[0];
  }

  // Rosters, starters, box totals.
  const teams = {}, box = {}, starters = {}, find = {}, final = {};
  let fiveKnown = true;
  line.forEach((t, i) => {
    const c = codes[i], b = readBox(chosen[i]), used = new Map();
    // "05" is number 5. If that would clash with another player on the team, both stay as printed.
    const plain = no => /^0\d$/.test(no) && no !== '00' ? no[1] : no, seen = b.players.map(p => plain(p.no));
    b.players.forEach((p, i) => { if (seen.filter(n => n === seen[i]).length === 1) p.no = seen[i]; });
    b.players.forEach(p => used.set(p.no, (used.get(p.no) || 0) + 1));
    const people = b.players.map(p => ({ ...p, id: p.no && used.get(p.no) === 1 ? p.no : '?' + p.name }));
    const vague = people.filter(p => p.id !== p.no);
    if (vague.length) problem('jersey', `${c}: no jersey number of their own in the box score, so shown by name: ${list(vague.map(p => p.name))}`);
    teams[c] = { name: t.name, roster: people.map(p => ({ no: p.id, name: p.name })) };
    starters[c] = people.filter(p => p.starter).map(p => p.id);
    if (new Set(starters[c]).size !== 5 || starters[c].length !== 5) { fiveKnown = false; problem('starters', `${c}: the box score marks ${starters[c].length} starters, not five`, ['M15']) }
    find[c] = matcher(people);
    box[c] = b.total; final[c] = t.final;
    if (b.summed) repairs.push(`${c}: no totals row in the box score, so its totals were added up from the player rows`);
  });

  // Lines, period by period.
  const lines = [], strange = [], both = [];
  sheets.forEach((t, k) => {
    const { cols, heads } = places[k], flip = k > 0 && swapped(heads);
    if (flip) repairs.push(`Period ${k + 1} lists the teams in the other order. It was read by the team names above the columns`);
    for (const r of bodyOf(t)) {
      const texts = cols.map(c => r.cells.find(x => x.col === c)?.text ?? '');
      if (texts[0] && texts[1]) both.push(texts.join(' / '));
      const clock = r.cells[0].text, found = [0, 1].filter(i => texts[i]);
      if (!found.length && r.cells.some(c => c.col > 0 && /[a-z]{3}/i.test(c.text))) strange.push(tidy(r.cells.map(c => c.text).join(' ')).slice(0, 80));
      for (const i of found) lines.push({ ...readLine(texts[i]), period: k + 1, team: codes[flip ? 1 - i : i], sec: seconds(clock), printed: clock });
    }
  });
  if (!lines.some(l => l.type !== 'unknown')) stop('no_plays', 'The play-by-play on this page could not be understood.');
  if (both.length) repairs.push(`${many(both.length, 'row')} held a play for each team. The away play was put first`);

  // Halves or quarters: the clock decides, then the page's own words.
  const early = lines.filter(l => l.period <= 2 && l.sec !== null), over10 = early.some(l => l.sec > 600);
  const halves = over10 || (sport !== 'womens' && early.filter(l => l.period === 1).length < 40 && (sport === 'mens' || sheets.length < 4));
  const format = halves ? { periods: 2, minutes: 20, overtime: 5 } : { periods: 4, minutes: 10, overtime: 5 };
  const length = p => (p > format.periods ? format.overtime : format.minutes) * 60;
  if (sheets.length < format.periods) problem('periods', `The page has ${many(sheets.length, 'period')} of plays, but this game should have ${format.periods}`);
  if ((sport === 'mens' && !halves) || (sport === 'womens' && halves)) repairs.push(`Read as ${halves ? 'two halves' : 'four quarters'}, because of the clock times in the plays`);

  // Clocks.
  const byPeriod = sheets.map(() => []);
  for (const l of lines) byPeriod[l.period - 1].push(l);
  const bad = [];
  byPeriod.forEach((ls, i) => {
    for (const l of wrongClocks(ls, length(i + 1))) { bad.push(`period ${i + 1} ${l.printed}`); l.sec = null }
    let last = length(i + 1);
    for (const l of ls) { l.noClock = l.sec === null; if (l.noClock) l.sec = last; else last = l.sec }
  });
  if (bad.length) repairs.push(`${many(bad.length, 'clock time')} could not be right (backwards or too long) and ${bad.length === 1 ? 'was' : 'were'} treated as missing: ${list(bad)}`);

  // Names.
  const fixed = new Map(), lost = new Map(), turned = new Map(), nameOf = {};
  for (const c of codes) nameOf[c] = new Map(teams[c].roster.map(p => [p.no, p.name]));
  for (const l of lines) {
    if (l.who === null) { l.id = null; continue }
    if (l.type === 'unknown' || l.type === 'timeout') continue;
    const r = find[l.team](l.who), key = `${l.team} ${l.who}`;
    l.id = r.id;
    if (r.how === 'tie' || r.how === 'none') lost.set(key, `${l.team}: "${l.who}" ${r.how === 'tie' ? 'could be more than one player' : 'is not in the box score'}`);
    else if (r.how?.startsWith('the box prints')) { if (!turned.has(l.team)) turned.set(l.team, new Set()); turned.get(l.team).add(l.who) }
    else if (r.how) fixed.set(key, `Name: ${l.team} "${l.who}" was read as ${r.id.startsWith('?') ? '' : '#' + r.id + ' '}${nameOf[l.team].get(r.id)} (${r.how})`);
  }
  repairs.push(...fixed.values());
  for (const [c, names] of turned) repairs.push(`Name order: ${c} names are the other way round in the box score. Turned to match: ${[...names].join('; ')}`);
  for (const text of lost.values()) problem('name', `Name not matched. ${text}. It stays marked with "?"`);

  // Lines that are left out.
  const count = type => lines.filter(l => l.type === type).length;
  const dead = count('dead'), blocked = count('block'), unknown = lines.filter(l => l.type === 'unknown'), odd = lines.filter(l => l.odd);
  if (dead) repairs.push(`Dead-ball rebounds left out: ${dead}`);
  if (blocked) repairs.push(`Block lines left out, the game shape has no place for them: ${blocked}`);
  if (odd.length) repairs.push(`Unknown shot type read as a jumper: ${list([...new Set(odd.map(l => l.what))])} (${many(odd.length, 'shot')})`);
  if (unknown.length || strange.length) problem('unknown_line', `${many(unknown.length + strange.length, 'line')} in the plays could not be understood: ${list([...new Set([...unknown.map(l => l.text.slice(0, 80)), ...strange])], 10)}`);

  // Assists and steals join the line they belong to.
  const live = l => ['shot', 'turnover', 'rebound'].includes(l.type), open = l => l.type === 'shot' && l.made && l.assist === undefined;
  const loneAssists = [], loneSteals = [], moved = [];
  const give = (shot, l) => { if (shot && shot.id !== l.id && l.who !== null) { shot.assist = l.id; return true } return false };
  const late = [];
  lines.forEach((l, i) => {
    if (l.type !== 'assist') return;
    for (let j = i - 1; j >= 0 && i - j <= NEAR && lines[j].period === l.period; j--) if (live(lines[j])) { if (lines[j].team === l.team && open(lines[j]) && give(lines[j], l)) return; break }
    late.push(i);
  });
  for (const i of late) {
    const l = lines[i], next = lines[i + 1];
    if (next && next.period === l.period && next.team === l.team && open(next) && give(next, l)) moved.push(`assist by "${l.who}" joined to the basket after it`);
    else loneAssists.push(l);
  }
  lines.forEach((l, i) => {
    if (l.type !== 'steal') return;
    const fits = j => { const x = lines[j]; return x && x.period === l.period && x.type === 'turnover' && x.team !== l.team && x.steal === undefined };
    let hit = -1;
    for (let d = 1; d <= NEAR && hit < 0; d++) for (const j of [i - d, i + d]) if (hit < 0 && fits(j) && lines[j].sec === l.sec) hit = j;
    for (const step of [-1, 1]) {   // no turnover at that clock time: the next line that matters, on either side
      let j = i + step;
      while (hit < 0 && lines[j]?.period === l.period && Math.abs(j - i) <= NEAR && !live(lines[j])) j += step;
      if (hit < 0 && fits(j)) { hit = j; moved.push(`steal by "${l.who ?? 'TEAM'}" joined to the turnover next to it, ${many(Math.abs(lines[j].sec - l.sec), 'second')} apart`) }
    }
    if (hit < 0) loneSteals.push(l); else lines[hit].steal = l.who === null ? '?TEAM' : l.id;
  });
  if (moved.length) repairs.push(`Lines joined although not in the usual place: ${list(moved)}`);
  if (loneAssists.length) problem('lone_assist', `${many(loneAssists.length, 'assist line')} had no basket to join: ${list(loneAssists.map(l => `${l.team} "${l.who ?? 'TEAM'}"`))}`, ['M14']);
  if (loneSteals.length) problem('lone_steal', `${many(loneSteals.length, 'steal line')} had no turnover to join: ${list(loneSteals.map(l => `${l.team} "${l.who ?? 'TEAM'}"`))}`, ['M07']);

  // Free throws: one shooter at one clock time is a set, whatever dead lines stand between.
  let set = null;
  const endSet = () => { if (set) set.forEach((l, i) => { l.n = i + 1; l.of = set.length }); set = null };
  const longSets = [];
  for (const l of lines) {
    if (l.type !== 'ft') { if (live(l)) endSet(); continue }
    const f = set?.[0];
    if (!f || f.period !== l.period || f.sec !== l.sec || f.team !== l.team || f.id !== l.id) { endSet(); set = [] }
    set.push(l);
    if (set.length === 4) longSets.push(`${l.team} "${l.who ?? 'TEAM'}" period ${l.period} ${mmss(l.sec)}`);
  }
  endSet();
  if (longSets.length) repairs.push(`More than three free throws in a row by one shooter at one clock time were kept as one set: ${list(longSets)}`);

  // Subs: an "in" and an "out" of one team at one clock time make one change.
  const runs = [], openRun = {}, spare = new Map(), noChange = [], alone = [];
  lines.forEach((l, i) => {
    if (l.type !== 'sub') { for (const c of codes) openRun[c] = null; return }
    let r = openRun[l.team];
    if (!r || r.period !== l.period || r.sec !== l.sec) runs.push(r = openRun[l.team] = { team: l.team, period: l.period, sec: l.sec, in: [], out: [] });
    (l.in ? r.in : r.out).push({ l, i });
  });
  const changes = new Map();   // line number -> [{in, out}]
  const swap = (a, b) => { const i = Math.max(a.i, b.i); if (!changes.has(i)) changes.set(i, []); changes.get(i).push({ in: a.l.id, out: b.l.id }) };
  for (const r of runs) {
    const outs = new Map(r.out.map(x => [x.l.id, x]));
    r.in = r.in.filter(x => { const y = outs.get(x.l.id); if (!y) return true; outs.delete(x.l.id); r.out.splice(r.out.indexOf(y), 1); noChange.push(`${r.team} "${x.l.who ?? 'TEAM'}"`); return false });
    const n = Math.min(r.in.length, r.out.length);
    for (let k = 0; k < n; k++) swap(r.in[k], r.out[k]);
    const left = [...r.in.slice(n), ...r.out.slice(n)];
    if (left.length) { const key = `${r.team} ${r.period} ${r.sec}`; if (!spare.has(key)) spare.set(key, { in: [], out: [] }); for (const x of left) spare.get(key)[x.l.in ? 'in' : 'out'].push(x) }
  }
  for (const s of spare.values()) {
    const n = Math.min(s.in.length, s.out.length);
    for (let k = 0; k < n; k++) swap(s.in[k], s.out[k]);
    alone.push(...[...s.in.slice(n), ...s.out.slice(n)].map(({ l }) => `${l.team} "${l.who ?? 'TEAM'}" ${l.in ? 'in' : 'out'}, period ${l.period} ${mmss(l.sec)}`));
  }
  if (noChange.length) repairs.push(`Subs left out because the player went in and out at the same moment: ${list(noChange)}`);
  if (alone.length) problem('lone_sub', `${many(alone.length, 'sub line')} had no partner and ${alone.length === 1 ? 'was' : 'were'} left out: ${list(alone)}`, ['M15']);

  // Events in order.
  const raw = [];
  const mark = (type, p) => raw.push({ period: p, clock: mmss(type === 'start' ? length(p) : 0), team: null, type });
  const nameUse = [];   // [player ids and team] of each play, for the lineup test
  lines.forEach((l, i) => {
    if (!i || lines[i - 1].period !== l.period) { if (i) mark('end', lines[i - 1].period); mark('start', l.period) }
    const e = { period: l.period, clock: mmss(l.sec), team: l.team, type: l.type };
    if (l.noClock) e.noClock = true;
    if (l.type === 'sub') { for (const c of changes.get(i) || []) raw.push({ ...e, ...c }); return }
    if (l.type === 'shot') Object.assign(e, { player: l.id, kind: l.kind, made: l.made, assist: l.assist ?? null });
    else if (l.type === 'ft') Object.assign(e, { player: l.id, made: l.made, n: l.n, of: l.of });
    else if (l.type === 'rebound') Object.assign(e, { player: l.id, off: l.off });
    else if (l.type === 'turnover') Object.assign(e, { player: l.id, steal: l.steal ?? null });
    else if (l.type === 'foul') e.player = l.id;
    else if (l.type !== 'timeout') return;
    raw.push(e);
  });
  mark('end', lines[lines.length - 1].period);

  // Lineups: carry on from the period before, or start each period with the starters.
  const replay = restart => {
    const five = {}, out = [], missed = [];
    let off = 0, plays = 0, added = 0;
    for (const c of codes) five[c] = new Set(starters[c]);
    const on = (c, id) => { if (id === null || id === undefined || id === '?TEAM') return; plays++; if (!five[c].has(id)) off++ };
    for (const e of raw) {
      if (e.type === 'sub') {
        const f = five[e.team];
        if (!f.has(e.out) || f.has(e.in)) { missed.push(e); continue }
        f.delete(e.out); f.add(e.in);
      }
      out.push(e);
      if (e.type === 'start' && e.period > 1 && restart) for (const c of codes) {
        const f = five[c], first = new Set(starters[c]), goes = [...f].filter(x => !first.has(x)), comes = [...first].filter(x => !f.has(x));
        comes.forEach((id, k) => { out.push({ period: e.period, clock: e.clock, team: c, type: 'sub', in: id, out: goes[k] }); added++ });
        five[c] = first;
      }
      if (e.type === 'shot' || e.type === 'ft' || e.type === 'rebound' || e.type === 'turnover' || e.type === 'foul') on(e.team, e.player);
      if (e.assist) on(e.team, e.assist);
      if (e.steal) on(other(e.team), e.steal);
    }
    return { out, missed, off, plays, added };
  };
  let events = raw;
  if (fiveKnown) {
    const carry = replay(false), again = replay(true), best = again.off + again.missed.length < carry.off + carry.missed.length ? again : carry;
    events = best.out;
    if (best === again) repairs.push(`Lineups start again from the starting five each period in this file. Subs added at the start of a period: ${again.added}`);
    if (best.missed.length) problem('sub_not_possible', `${many(best.missed.length, 'sub')} could not happen with the five on court and ${best.missed.length === 1 ? 'was' : 'were'} left out, so lineups cannot be trusted`, ['M15']);
    if (best.off * LEAN > best.plays) problem('lineups', `${best.off} of ${best.plays} plays are by someone listed as off the court`, ['M15']);
  }

  // Totals from the events against the page's own totals.
  const sum = c => {
    const mine = events.filter(e => e.team === c), n = f => mine.filter(f).length, shot = e => e.type === 'shot', three = e => shot(e) && e.kind === 'three', ft = e => e.type === 'ft', made = f => e => f(e) && e.made;
    return { points: 2 * n(made(shot)) + n(made(three)) + n(made(ft)), fga: n(shot), tpa: n(three), fta: n(ft), fgm: n(made(shot)), tpm: n(made(three)), ftm: n(made(ft)), oreb: n(e => e.type === 'rebound' && e.off), dreb: n(e => e.type === 'rebound' && !e.off),
      to: n(e => e.type === 'turnover'), ast: n(e => shot(e) && e.assist !== null), stl: events.filter(e => e.team === other(c) && e.type === 'turnover' && e.steal !== null).length };
  };
  const checks = [], plays = { [away]: sum(away), [home]: sum(home) };
  for (const c of codes) {
    for (const total of TOTALS) {
      const p = plays[c][total], b = box[c][total], match = p === b && (total !== 'points' || p === final[c]);
      checks.push({ total, team: c, plays: p, box: b, match });
      if (!match) problem(total === 'points' ? 'points' : 'total', `${c} ${SAY[total]}: the plays give ${p}, the box score says ${b ?? 'nothing readable'}${total === 'points' && final[c] !== b ? ` and the final score is ${final[c]}` : ''}`, BLOCKS[total]);
    }
    for (const total of ['fgm', 'tpm', 'ast']) if (plays[c][total] !== box[c][total]) problem('total', `${c} ${SAY[total]}: the plays give ${plays[c][total]}, the box score says ${box[c][total] ?? 'nothing readable'}`, BLOCKS[total]);
  }
  const missed = events.filter(e => !e.made && (e.type === 'shot' || (e.type === 'ft' && e.n === e.of))).length, boards = events.filter(e => e.type === 'rebound').length;
  if (Math.abs(missed - boards) * 10 > missed) problem('rebounds', `${missed} missed shots but ${boards} rebounds in the plays. More than 10% apart`, BLOCKS.oreb);

  // The finished game. Ids come from the address and the plays, so two pages never share one.
  const id = 'g' + hash(`${url || page.address}|${line.map(t => t.name).join('|')}|${lines.map(l => l.printed + l.team + l.text).join('|')}`);
  events = events.map((e, i) => { const { period, clock, team, type, ...rest } = e; return { id: `${id}-${i + 1}`, seq: i + 1, period, clock, team, type, ...rest } });
  const when = /(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/.exec(page.details.get('date') || '') || /(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(page.title);
  const date = when && +when[1] <= 12 && +when[2] <= 31 ? `${when[3].length === 2 ? '20' + when[3] : when[3]}-${when[1].padStart(2, '0')}-${when[2].padStart(2, '0')}` : null;
  if (!date) problem('date', 'The date of the game could not be read');
  const ok = checks.every(c => c.total !== 'points' || c.match);
  const game = { id, date, home, away, us: codes[side], opp: codes[1 - side], format, final, starters, events, links: [], problems,
    source: { system: 'sidearm', url: url || page.address, readAt: typeof readAt === 'string' ? readAt : null, box } };
  return { game, teams, report: { ok, checks, repairs, problems: problems.map(p => ({ ...p, blocks: p.blocks.slice() })) } };
}
