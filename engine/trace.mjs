// The number tracer. Reads a sentence the way a careful coach would and checks every number, name and direction word
// against the claim's facts. Anything it cannot place is a problem: unknown means blocked.
//
// How: 1. cut the text into tokens (numbers, things counted, teams, players, "usual" words, direction words);
//      2. for each number work out what is counted, by whom, and whether it is tonight's or the usual figure;
//      3. look for a fact that says exactly that.

import { isUnknown } from './measures.mjs';

const SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const UNITS = SMALL.slice(1, 10).join('|'), WORDNUM = `(?:(?:${Object.keys(TENS).join('|')})(?:[- ](?:${UNITS}))?|${SMALL.slice().reverse().join('|')})`;
function wordValue(w) {
  w = w.toLowerCase(); const i = SMALL.indexOf(w); if (i >= 0) return i;
  const [a, b] = w.split(/[- ]/); return TENS[a] + (b ? SMALL.indexOf(b) : 0);
}
const IT = '(?:it|the ball|the rock|possession)';
// [pattern, type, value]. First match wins, so longer phrases come first. `voice` says who the phrase makes the doer.
const PHRASES = [
  ['one[- ]offs?|one[- ]on[- ]ones?|one[- ]and[- ]ones?|one another|no one|(?:this|that|the|each|every|which) one\\b(?! of)|one thing|at once|once (?:again|more)|one more (?:time|thing)|one (?:possession|trip|play|stop) at a time|half[- ]?court|one (?:and done|shot(?= and| each|\s*[.!]|$))|(?:one|two|both) (?:hands?|feet|eyes)|double[- ]teams?|triple[- ]threat|50[- ]50|fifty[- ]fifty|no matter|no doubt|no more|any ?more|more or less', 'word'],
  ['(?:first|second|1st|2nd)[- ]half|half ?time|(?:first|second|third|fourth|1st|2nd|3rd|4th)[- ]quarter|overtime|(?:final|last|opening|closing|next|previous|whole|entire|each|every|per|this|that|the)[- ](?:quarters?|period|half)(?! of)|(?:first|second|third|fourth|final|last|1st|2nd|3rd|4th)[- ]periods?|in (?:two|three|four|\\d+) minutes', 'period'],
  ['second[- ]chance points?|points? (?:off|on|from|after) (?:their |your |those |its )?(?:second chances|offensive (?:rebounds|boards))', 'noun', 'points', { q: 'second' }],
  ['second[- ]chances?', 'noun', 'oreb'],
  ['other (?:two[- ]point(?:ers?)?(?: shots?| tries| attempts)?|2[- ]point(?:ers?)?(?: shots?| tries| attempts)?|twos|2s)|jumpers?|jump shots?|mid[- ]?range (?:shots?|jumpers?|twos)', 'noun', 'otherTwos'],
  ['(?:two|2)[- ]?(?:point(?:ers?)?|pt)(?: shots?| tries| try| attempts?)|(?:two|2)[- ]pointers?|twos|2s', 'noun', 'twos'],
  ['(?:three|3)[- ]?(?:point(?:ers?)?|pt)(?: shots?| tries| try| attempts?)|(?:three|3)[- ]pointers?|threes|3s', 'noun', 'threes'],
  ['(?:shots?|tries|attempts|looks)(?: from)? (?:inside|within) the (?:arc|three[- ]point line|3[- ]point line)', 'noun', 'twos'],
  ['(?:shots?|tries|attempts|looks)(?: from)? (?:outside|beyond|behind|past) the (?:arc|three[- ]point line|3[- ]point line)', 'noun', 'threes'],
  ['offensive[- ](?:rebound(?:s|ing)?|boards?|glass) (?:chances|opportunities|tries)', 'noun', 'chances', { part: 'oreb' }], ['defensive[- ](?:rebound(?:s|ing)?|boards?|glass) (?:chances|opportunities|tries)', 'noun', 'chances', { part: 'dreb' }],
  ['(?:rebound(?:ing)?|board) (?:chances|opportunities)|available rebounds', 'noun', 'chances'],
  ['offensive (?:rebound(?:s|ing)?|boards?|glass)|extra chances', 'noun', 'oreb'], ['defensive (?:rebound(?:s|ing)?|boards?|glass)', 'noun', 'dreb'],
  ['rebound(?:s|ing)?|boards?|loose balls?', 'noun', 'rebounds'], ['missed (?:shots?|layups?|twos)|misses|miss(?= (?:you|they|opponents))|chances|opportunities', 'noun', 'chances'],
  [`(?:turn(?:ed|s|ing)?|cough(?:ed|s|ing)?) (?:${IT} (?:over|up)|over ${IT}|up ${IT})|(?:lost|loses?|losing|gave|gives?|giving|threw|throw(?:s|ing)?) (?:${IT}(?: away)?|away ${IT}|up ${IT})(?! back)`, 'noun', 'turnovers', { voice: 'active' }],
  ['(?:unforced|dead[- ]ball|self[- ]inflicted) (?:turnovers?|mistakes?|giveaways?)|(?:were not|weren\'t|not) steals', 'noun', 'unforced'],
  ['turnovers?|giveaways?|(?:lost|live) balls?|miscues?', 'noun', 'turnovers'],
  [`(?:stole|steals|stealing|took|takes|ripped|swiped|picked|poked)(?: away)? (?:${IT}|your pockets?)(?: away)?|stole|stealing|picked your pockets?`, 'noun', 'steals', { voice: 'active' }],
  ['stolen|stripped|picked off|picked clean|ripped away|taken away|swiped', 'noun', 'steals', { voice: 'passive' }], ['steals?|strips|thefts|pickpockets', 'noun', 'steals'],
  ['points?|pts', 'noun', 'points'], ['free[- ]throws?|foul shots?|fts?|freebies', 'noun', 'throws'],
  ['(?:at|from|to|on) the (?:free[- ]throw |foul |charity )?(?:line|stripe)', 'line'],
  ['layups?|lay[- ]ups?|(?:shots|tries|looks|attempts|finishes) (?:at|around) the (?:rim|basket)|(?:at|to) the rim', 'noun', 'layups'],
  ['assists?|assisted(?: baskets?)?|(?:off|from) (?:a|the) (?:pass|teammate\'s pass)|dimes', 'noun', 'assists'], ['baskets?|buckets?|made (?:shots?|field goals?)|makes', 'noun', 'baskets'],
  ['(?:per|a|each|every) (?:possession|trip)|per (?:100|hundred) (?:possessions|trips)', 'rate'], ['possessions?|trips?', 'noun', 'possessions'],
  ['shots|attempts|tries|field goals(?: attempted)?|looks', 'noun', 'shots'], ['fouls?|whistles?', 'noun', 'fouls'],
  ['blocks|blocked shots|dunks|minutes?|players?|timeouts?|feet|charges|deflections|quarters|halves|years?|days?|weeks?|months?|runs?|wins|losses|points of|teams of', 'noun', 'other'], ['seconds', 'noun', 'seconds'],
  ['per game|a game|a night|per night|each (?:game|night)|on average|most (?:games|nights)|(?:on|in) (?:a|an|the|your) (?:usual|normal|typical|average|ordinary|regular) (?:game|night)|as a rule|before tonight|coming in(?:to tonight)?|in (?:your |the )?(?:earlier|previous|other) games', 'usual'],
  ['usual(?:ly)?|normal(?:ly)?|typical(?:ly)?|averag(?:es?|ed|ing)|norm|ordinar(?:y|ily)|generally|regular(?:ly)?', 'usual'], ['tonight(?:\'s)?|this game|today|this time|in this one', 'tonight'],
  ['games?|nights?|outings?|contests?', 'noun', 'games'],
  ['g[ai]ve(?:s|n)? up|giving up|allow(?:ed|ing|s)?|conced(?:e|ed|es|ing)|surrender(?:ed|ing|s)?|let|lets|letting|lost|los(?:e|es|ing)|yield(?:ed|s)?|coughed up', 'suffer'], ['forc(?:e|ed|es|ing)', 'force'],
  ['made|hit|sank|converted|finished|knocked down|make(?= (?:about |around |only |just )?\\d)', 'made'], ['missed', 'missed'],
  ['twice|double(?:d)?|triple(?:d)?|tripled', 'mult'], ['(?:two|three)[- ](?:thirds|quarters|fourths|fifths)|(?:a|one)[- ](?:third|quarter|fourth|fifth)|half|halved', 'frac'],
  ['(?:most|the majority|majority|a majority|the bulk|nearly all|almost all) of|mostly', 'share'],
  ['at (?:most|least|best|worst)', 'word'], ['most|least|best|worst|highest|lowest|(?:season|career)[- ](?:highs?|lows?|best|worst)|record', 'super'],
  ['more|fewer|less|above|below|better|worse|higher|lower|increased?|decreased?|rose|risen|fell|dropp?ed|jumped|climbed|improved|up|down', 'dir'],
  ['percent|per cent|pct|%', 'percent'], ['dozen', 'dozen'], ['times', 'times'],
  ['first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\\d+(?:st|nd|rd|th)', 'ordinal'],
  ['effort|attitude|laz(?:y|iness)|injur(?:y|ies|ed)|fixed|guarantee[ds]?|statistical(?:ly)?|p-value|confidence score', 'banned'],
].map(([re, type, v, more]) => ({ re: new RegExp(`(?:${re})(?![\\w])`, 'iy'), type, v, more }));
const NUMBER = new RegExp(`\\$?(\\d+(?:,\\d{3})+|\\d+(?:\\.\\d+)?|\\.\\d+)|(${WORDNUM})(?![\\w])`, 'iy');

// Which facts a word can stand for.
const MEANS = { rebounds: ['oreb', 'dreb', 'chances'] };
const means = v => MEANS[v] || [v];
const MADE = { throws: 'throwsMade', layups: 'layupsMade', otherTwos: 'otherTwosMade' };
const WE = new Set(['you', 'we', 'us']), OUR = new Set(['your', 'our', 'yours', 'ours']), THEY = new Set(['they', 'them', 'opponents', 'opponent', 'teams', 'opposition']), THEIR = new Set(['their', 'theirs']);
const PREP = new Set(['from', 'to', 'against', 'off', 'by', 'on', 'over', 'for', 'with', 'past', 'versus', 'vs', 'after', 'beating', 'playing', 'facing', 'led', 'leads', 'paced', 'ripped', 'hurt', 'burned', 'beat', 'cost']);
const SPLIT = new Set(['and', 'but', 'while', 'when', 'where', 'whereas', 'compared', 'instead', 'versus', 'vs', 'than', 'although', 'though', 'yet', 'because', 'so', 'which', 'not']);
const SOFT = new Set(['from', 'against', 'off', 'on', 'after']);
const AFTER = new Set(('of or were was are is be been came come went times total in all and this that those these them usually instead here there on by from to with right per each apiece again for while as than at the off after before because if which who when a an now last every your you we they not but so because led turned ended became until through during it its their our only just even extra combined together compared versus against where straight against out over into though although yet has had have did do that\'s').split(' ').filter(w => w !== 'straight' && w !== 'extra'));
const ORDERS = new Set('protect get take keep box make cut stop work attack drive crash foul defend send limit sprint share push look value secure finish grab put win clean be don\'t do give hit go run move pass slow shut tighten guard contest block lock own feed find use turn build bring try let\'s let start stay wait allow avoid fight chase pressure trap play set reach draw force create swing kick shoot rebound handle treat hold reduce force lower raise'.split(' '));
// Everyday words that may start with a capital at the start of a sentence or in a title.
const PLAIN = new Set([...ORDERS, ...AFTER, ...WE, ...OUR, ...THEY, ...THEIR, ...PREP, ...SPLIT, ...('i pattern over nobody nothing something everything everyone someone nearly almost about around roughly exactly another other both some any many much several no yes well still also then next until once overall first ball balls rim line glass paint floor court defense offense defence offence team coach coaches film clip clips practice practise plays play tonight\'s chances passing shooting ones thing things how what why whose late early quick longer possessions being having getting giving allowing losing taking making letting there\'s here\'s it\'s they\'re you\'re we\'re that\'s bench guards bigs wing wings help hands strong careful patient sure see watch his her he she him hard back good great nice big way care safe less out up down in transition ahead across under without within between seen because loose key main focus point note count number figure rate share result cost damage finally meanwhile however though since despite after unfortunately').split(' ')]);

const COMMON = w => PLAIN.has(w) || /^(none|points?|free|shots?|layups?|turnovers?|steals?|opponents?|assists?|rebounds?)$/.test(w);
const DID = /^\s+(?:had|has|got|took|grabbed|scored|shot|made|missed|turned|stole|gave|lost|led|leads|and|was|were|set|did|hit|committed|coughed)\b/i;
const straight = s => String(s ?? '').replace(/[’‘]/g, "'").replace(/\u00a0/g, ' ').trim();
// "Doe, Jane" and "Jane Doe Jr." both have the last name Doe.
const SUFFIX = /[\s,]+(?:jr|sr|ii|iii|iv|v)\.?$/i;
function readName(name) {
  const full = straight(name), bare = full.replace(SUFFIX, ''), [last, first] = bare.includes(',') ? bare.split(',').map(x => x.trim()) : [bare.split(/\s+/).pop(), ''];
  return { last, all: [...new Set([full, bare, ...(first ? [`${first} ${last}`] : [])])].filter(x => x.length > 1) };
}
const near = (a, b, tol) => Math.abs(a - b) <= tol + 1e-9;
const clean = w => w.toLowerCase().replace(/[’]/g, "'");

export function trace(text, claim, season) {
  const problems = [], say = p => { if (!problems.includes(p)) problems.push(p) }, facts = claim.facts || {}, us = facts.us?.code || season?.us, opp = facts.opp?.code || null;
  const pattern = claim.kind === 'pattern', good = claim.role === 'good';
  const items = facts.items || [], pairs = facts.pairs || [], people = facts.players || [], links = facts.links || [], score = facts.score;
  const primary = items.find(i => !i.q || i.q !== 'total');

  // ---- 1. Tokens ----
  const src = String(text).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\u00a0/g, ' ');
  const teams = Object.entries(season?.teams || {}).map(([code, t]) => ({ code, name: straight(t.name) || code }));
  for (const t of [facts.us, facts.opp]) if (t && !teams.some(x => x.code === t.code)) teams.push({ code: t.code, name: straight(t.name) || t.code });
  const sideOf = code => code === us ? 'us' : code === opp ? 'opp' : 'other', parts = new Map(), names = [];
  for (const t of teams) for (const w of t.name.split(/\s+/)) if (w.length > 2 && /^[A-ZÀ-Þ]/.test(w) && !PLAIN.has(w.toLowerCase())) parts.set(w, parts.has(w) ? null : t);
  const safe = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const t of teams) names.push([new RegExp(`${safe(t.name)}(?![\\w])`, 'iy'), t, true], [new RegExp(`${safe(t.code)}(?![\\w])`, 'y'), t]);
  names.sort((a, b) => b[0].source.length - a[0].source.length);
  for (const [w, t] of parts) if (t) names.push([new RegExp(`${safe(w)}(?![\\w])`, 'y'), t]);
  const roster = Object.entries(season?.teams || {}).flatMap(([code, t]) => (t.roster || []).filter(p => straight(p.name)).map(p => ({ no: p.no, code, ...readName(p.name) })));
  const fulls = new Map(), lasts = new Map(), put = (map, w, p) => map.set(w, [...(map.get(w) || []), p]);
  for (const p of roster) { for (const w of p.all) put(fulls, w.toLowerCase(), p); if (p.last) put(lasts, p.last, p) }
  // Longest first, so that "Smith-Jones" is never read as "Smith".
  const long = map => [...map].sort((a, b) => b[0].length - a[0].length);
  const fullNames = long(fulls).filter(([w]) => /\s/.test(w)).map(([w, l]) => [new RegExp(`${safe(w)}(?![\\w])`, 'iy'), l]), lastNames = long(lasts).map(([w, l]) => [new RegExp(`${safe(w)}(?![\\w]|-[A-Z])`, 'y'), l, COMMON(w.toLowerCase())]);
  // People the reader could not match. Their raw names are never used: that would be a guess.
  const lost = new Map([['us', new Set()], ['opp', new Set()]]);
  const unknown = (side, no) => { if (isUnknown(no)) for (const w of straight(no.slice(1)).toLowerCase().match(/[a-zà-ÿ]{3,}/g) || []) lost.get(side)?.add(w) };
  for (const p of people) unknown(sideOf(p.team), p.no); for (const l of links) { unknown('us', l.from); unknown('us', l.to) }

  const T = []; let i = 0;
  const at = re => { re.lastIndex = i; return re.exec(src) }, take = (m, tok) => { T.push({ raw: m, ...tok, pos: i }); i += m.length };
  const boundary = () => i === 0 || !/[\w]/.test(src[i - 1]);
  const ownerBefore = () => { const p = T.at(-1), q = p?.t === 'poss' && p.s === "'s" ? T.at(-2) : p; return q?.side === 'opp' || q?.side === 'other' ? 'opp' : 'us' };
  const NOBODY = /an? (?:(?:unknown|unidentified) player|player (?:that |who )?(?:we|you) (?:could|can) ?(?:not|n't) (?:identify|name|match))(?![\w])/iy;
  scan: while (i < src.length) {
    const c = src[i];
    if (/[ \t"*_]/.test(c)) { i++; continue }
    if (c === '\n') { take(c, { t: 'end' }); continue }
    let m;
    if (c === '%') { take(c, { t: 'percent' }); continue }
    if (boundary() || /[#]/.test(c)) {
      if ((m = at(/(?:#|no\.? ?(?=\d)|number (?=\d)|jersey (?=\d))\s?(\d+)(?![\d.%]*\d)/iy))) { const side = ownerBefore(), last = T.at(-1); const tok = { t: 'player', no: m[1], side, team: side === 'us' ? us : opp }; take(m[0], tok); continue }
      if ((m = at(NOBODY))) { const side = ownerBefore(); take(m[0], { t: 'player', no: '?', unknown: true, side, team: side === 'us' ? us : opp, named: true }); continue }
      const person = (m, list) => {
        const prev = T.at(-1), side = ownerBefore(), on = code => list.filter(x => x.code === code), mine = on(side === 'us' ? us : opp), same = mine.length ? mine : on(side === 'us' ? opp : us);
        const p = list.length === 1 ? list[0] : same.length === 1 ? same[0] : null;
        if (prev?.t === 'player' && !prev.named) { if (!list.some(x => x.code === prev.team && x.no === prev.no)) say(`"${m}" is not ${prev.raw}`); prev.named = true; prev.raw += ` ${m}`; i += m.length; return }
        if (p && list === lasts.get(p.last) && lost.get(sideOf(p.code))?.has(p.last.toLowerCase())) say(`"${m}" could be someone the record did not match`);
        if (!p) { say(same.length > 1 ? `"${m}" could be ${same.length} players` : `unknown player "${m}"`); take(m, { t: 'word', w: clean(m), known: true }); return }
        take(m, { t: 'player', no: p.no, team: p.code, side: sideOf(p.code), named: true });
      };
      const team = m => t => { const side = sideOf(t.code); if (side === 'other') say(`"${m}" is not in this claim`); take(m, { t: 'team', side }) };
      for (const [re, l] of fullNames) if ((m = at(re))) { person(m[0], l); continue scan }
      for (const [re, t, full] of names) if (full && (m = at(re))) { team(m[0])(t); continue scan }
      for (const [re, l, plain] of lastNames) if ((m = at(re))) {
        // "You", "Long" and "Box" are also last names. At the start of a sentence they are ordinary words, unless they did something.
        const last = T.at(-1), begins = !last || last.t === 'end' || last.raw === ':';
        if (plain && begins && (WE.has(m[0].toLowerCase()) || THEY.has(m[0].toLowerCase()) || !DID.test(src.slice(i + m[0].length)))) continue;
        person(m[0], l); continue scan;
      }
      for (const [re, t] of names) if ((m = at(re))) { const side = sideOf(t.code); if (side === 'other') say(`"${m[0]}" is not in this claim`); take(m[0], { t: 'team', side }); continue scan }
      if ((m = at(/(\d+)\s?[-–]\s?(\d+)(?![\w])/y))) { take(m[0], { t: 'score', a: +m[1], b: +m[2] }); continue }
      if ((m = at(/(\d+|[a-z]+)[-/](?:(?:of|for)-)?(\d+|[a-z]+)(?![\w])/iy)) && (/^\d+\/\d+$/.test(m[0]) || /-(of|for)-/i.test(m[0]))) {
        const val = x => /\d/.test(x) ? +x : new RegExp(`^${WORDNUM}$`, 'i').test(x) ? wordValue(x) : NaN;
        if (!isNaN(val(m[1])) && !isNaN(val(m[2]))) { const n = i; T.push({ t: 'num', v: val(m[1]), raw: m[1], pos: n }, { t: 'word', w: 'of', raw: 'of', pos: n }, { t: 'num', v: val(m[2]), raw: m[2], pos: n }); i += m[0].length; continue }
      }
      if (/^(?:the )?other (?:team|side)\b/i.test(src.slice(i))) { m = /^(?:the )?other (?:team|side)/i.exec(src.slice(i)); take(m[0], { t: 'team', side: 'opp' }); continue }
      if ((m = at(/once(?![\w])/iy)) && !at(/once (?:again|more|you|they|the|it)/iy)) { take(m[0], { t: 'num', v: 1, dec: 0 }); continue }
      if ((m = at(/none(?= of)/iy))) { take(m[0], { t: 'num', v: 0, dec: 0 }); continue }
      for (const p of PHRASES) if ((m = at(p.re))) {
        // "8 times": two; "twice" on its own is a count, "twice as many" is a comparison.
        if (p.type === 'mult' && /^twice$/i.test(m[0]) && !/^twice (?:as|your|the|what|that|their)/i.test(src.slice(i))) { take(m[0], { t: 'num', v: 2, dec: 0 }); continue scan }
        if (p.type === 'usual' && /^a (?:game|night)$/i.test(m[0]) && ['in', 'for', 'after', 'such'].includes(T.at(-1)?.w)) { take(m[0], { t: 'word', w: 'game' }); continue scan }
        if (p.type === 'word') { take(m[0], { t: 'word', w: clean(m[0]), known: true }); continue scan }
        take(m[0], { t: p.type, w: clean(m[0]), v: p.v, ...p.more }); continue scan;
      }
      if ((m = at(NUMBER))) { const d = m[1]?.replace(/,/g, ''); take(m[0], { t: 'num', v: d !== undefined ? +d : wordValue(m[2]), dec: d?.includes('.') ? d.split('.')[1].length : 0 }); continue }
    }
    if ((m = at(/'s?(?![\w])/y)) && T.length) { take(m[0], { t: 'poss', s: "'s" }); continue }
    if ((m = at(/[A-Za-zÀ-ÿ]+(?:'[a-z]+)?/y))) {
      const w = clean(m[0]);
      if (/^[A-ZÀ-Þ]/.test(m[0]) && (lost.get('us').has(w) || lost.get('opp').has(w)) && !(PLAIN.has(w) && (!T.length || T.at(-1).t === 'end'))) say(`"${m[0]}" is someone the record did not match`);
      if (WE.has(w)) take(m[0], { t: 'team', side: 'us', w }); else if (THEY.has(w)) take(m[0], { t: 'team', side: 'opp', w });
      else if (OUR.has(w)) take(m[0], { t: 'poss', side: 'us', w }); else if (THEIR.has(w)) take(m[0], { t: 'poss', side: 'opp', w });
      else if (/^(we|you|they)'/.test(w)) take(m[0], { t: 'team', side: w.startsWith('they') ? 'opp' : 'us', w });
      else take(m[0], { t: 'word', w }); continue;
    }
    if (/[.!?]/.test(c)) { take(c, { t: 'end' }); continue }
    if (/[,;:()–—-]/.test(c)) { take(c, { t: 'sep' }); continue }
    if (/\d/.test(c)) { m = at(/[\d.,]+/y); say(`cannot place "${m[0]}"`); i += m[0].length; continue }
    i++;
  }

  // Possessive "Sample State's" becomes one token that owns what follows. "a dozen" is a number.
  const L = [];
  for (const t of T) {
    const p = L.at(-1);
    if (t.t === 'poss' && t.s) { if (p?.side) p.owns = true; continue }
    if (t.t === 'dozen') { if (p?.t === 'num') p.v *= 12; else { if (p?.w === 'a') L.pop(); L.push({ ...t, t: 'num', v: 12, dec: 0 }) } continue }
    if (t.t === 'percent' && p?.t === 'num') { p.pct = true; continue }
    L.push(t);
  }
  const sameNo = (no, tok) => tok.unknown ? isUnknown(no) : no === tok.no;
  const sentences = [[]];
  for (const t of L) if (t.t === 'end') { if (sentences.at(-1).length) sentences.push([]) } else sentences.at(-1).push(t);

  // ---- Facts about change: tonight against the usual figure ----
  const both = (what, who, q) => items.filter(x => x.when === 'tonight' && !x.per && means(what).includes(x.what) && (!who || x.who === who) && (!q || x.q === q))
    .map(x => ({ item: x, now: x.n, was: items.find(u => u.when === 'usual' && !u.expected && u.what === x.what && u.who === x.who && u.q === x.q)?.n })).filter(x => x.was !== undefined);
  const isPrimary = x => primary && x.what === primary.what && x.who === primary.who && x.q === primary.q;
  const rateSign = () => claim.baseline ? Math.sign(claim.result.value - claim.baseline.value) * (claim.measure === 'M10' && primary?.what === 'oreb' ? -1 : 1) : 0;
  const signs = what => { const s = new Set(); for (const x of both(what)) { s.add(Math.sign(x.now - x.was)); if (isPrimary(x.item)) s.add(rateSign()) } s.delete(0); return s };
  const wanted = what => { const s = new Set(); for (const x of items) if (x.q !== 'total' && means(what).includes(x.what) && x.who) s.add((x.who === 'us') === ['turnovers', 'fouls', 'unforced', 'otherTwos'].includes(x.what) ? -1 : 1); return s };

  // ---- 2 and 3. Sentence by sentence ----
  let carry = [], carryQ = null;
  for (const S of sentences) if (S.length) readSentence(S);
  return { ok: problems.length === 0, problems };

  function readSentence(S) {
    const words = S.map(t => t.w || ''), has = (...w) => words.some(x => w.includes(x)), first = S[0], said = S.map(t => t.raw).join(' ').toLowerCase();
    const order = (first.t !== 'team' && first.t !== 'player' && ORDERS.has(words[0]) || first.t === 'suffer' && /^(give|allow|let)/i.test(first.raw)) || /\b(need to|needs to|must|have to|should|let's|next game|next time|try to|goal|aim)\b/.test(said);
    checkNames(S);

    const find = (a, b, f, back) => { if (back) { for (let k = b - 1; k >= a; k--) if (f(S[k], k)) return k } else for (let k = a; k < b; k++) if (f(S[k], k)) return k; return -1 };
    const isNoun = t => t.t === 'noun';

    // Numbers, with "n of m" kept together.
    const groups = [];
    for (let k = 0; k < S.length; k++) {
      const t = S[k];
      if (t.t !== 'num') continue;
      let j = k + 1, linked = false, every = false, owner = null;
      if (['of', 'for'].includes(words[j])) { linked = true; j++ } else if (words[j] === 'out' && words[j + 1] === 'of') { linked = true; j += 2 } else if (words[j] === 'in' && S[j + 1]?.t === 'num') { linked = every = true; j++ }
      if (linked) {
        while (S[j] && (['the', 'those', 'these', 'all', 'every', 'its', 'about'].includes(words[j]) || S[j].t === 'poss' || (S[j].side && S[j].owns))) { if (words[j] === 'every') every = true; if (S[j].side) owner = S[j].side; j++ }
        if (S[j]?.t === 'num' && !t.pct) {
          // "its" is the team spoken about; "their" can be us when the sentence calls us by name.
          const it = S.slice(k + 1, j).find(x => x.w === 'its' || x.w === 'their'), s = it ? subjectAt(k) : -1;
          if (it && s >= 0 && (it.w === 'its' || (S[s].side === 'us' && !S[s].w))) owner = it.w === 'its' ? S[s].side : null;
          if (!owner && !it) { let n = j + 1; while (n < S.length && n < j + 4 && S[n].t !== 'noun') n++; if (S[n]?.t === 'noun') owner = byWhom(n) }
          groups.push({ a: k, b: j, n: t, m: S[j], every, owner }); k = j; continue }
      }
      const next = S[k + 1];
      if (['or', 'to'].includes(words[k + 1]) && S[k + 2]?.t === 'num') { groups.push({ a: k, b: k + 2, n: t, range: S[k + 2] }); k += 2; continue }
      if (next?.t === 'times' && /^(as|more|your|the|what|their)$/.test(words[k + 2]) || next?.t === 'times' && /^(usual|normal)$/.test(words[k + 2])) { t.t = 'mult'; t.k = t.v; continue }
      groups.push({ a: k, b: k, n: t });
    }
    groups.forEach((g, x) => {
      const prev = groups[x - 1], next = groups[x + 1], from = prev ? prev.b + 1 : 0, to = next ? next.a : S.length;
      const split = prev ? cutAt(from, g.a) : 0; g.left = [split < g.a ? split : from, g.a]; g.right = [g.b + 1, next ? cutAt(g.b + 1, next.a) : cutAt(g.b + 1, S.length)]; g.rest = [g.b + 1, to]; g.gapSplit = !prev || cutAt(from, g.a) < g.a;
    });
    function cutAt(a, b) {
      for (let k = a; k < b; k++) {
        if (S[k].t === 'sep' || S[k].t === 'mult' || (words[k] === 'to' && k + 1 === b && S[b]?.t === 'num') || SPLIT.has(words[k])) return k;
        if (SOFT.has(words[k])) { const n = S[k + 1]; if (!n || k + 1 >= b || n.t === 'usual' || n.t === 'poss' || (['a', 'an', 'the', 'just', 'only'].includes(n.w) && !S.slice(k, b).some(t => t.t === 'noun'))) return k }
      }
      return b;
    }

    likeForLike();
    const nouns = []; let frameBefore = null;
    groups.forEach((g, x) => {
      if (g.same) { checkSame(g); return }
      if (g.chances) { checkChances(g); return }
      // What is counted?
      const times = S[g.b + 1]?.t === 'times';
      let r = times ? -1 : find(...g.right, isNoun), l = find(...g.left, isNoun, true);
      if (r >= 0 && l >= 0 && ['were', 'was', 'are'].includes(words[g.b + 1]) === false && S[l].voice && !S[r].voice && r - g.b > 4) r = -1;
      let k = r >= 0 ? r : l; if (k < 0) k = find(...g.rest, isNoun);
      if (r < 0 && !times) {
        const w = S[g.b + 1];
        if (w?.t === 'word' && !w.known && !AFTER.has(w.w) && !g.n.pct) { say(`"${S[g.b].raw} ${w.raw}" is not a fact of this claim`); return }
      }
      g.nounAt = k; g.noun = k >= 0 ? kind(k, g) : null;
      if (k < 0 && scoredBefore(g)) g.noun = 'points';
      const second = (g.m || g.n.pct) && r >= 0 ? find(r + 1, g.right[1], isNoun) : -1; g.noun2 = second >= 0 ? S[second].v : null;
      if (g.noun !== 'points' && nouns.includes('points') && /^(off|after|from|on)$/.test(words[g.b + 1])) { g.noun = 'points'; g.nounAt = -1 }   // "15 points off steals and 23 off turnovers"
      // Tonight or usual?
      g.when = g.fixed || frame(g); if (!g.when) g.when = frameBefore === 'usual' && x && words[g.a - 1] === 'and' && !has('tonight') ? 'usual' : 'tonight';
      frameBefore = g.when;
      if (g.noun === 'points') { g.q = quality(g); if (!g.q && carryQ && (g.when === 'usual' || /\b(into|those|them|these|that|it|off|after|way|cost|led|meant)\b/.test(said))) g.q = carryQ; }
      checkGroup(g, x);
      if (g.noun) nouns.push(g.noun); if (g.noun2) nouns.push(g.noun2);
      if (g.noun === 'points' && g.q && g.q !== 'total') carryQ = g.q;
    });

    S.forEach((t, k) => {
      if (t.t === 'mult' || t.t === 'frac' || t.t === 'share') checkShare(t, k);
      else if (t.t === 'dir') checkDirection(t, k);
      else if (t.t === 'super') { if (!playerLead(k)) say(`"${t.raw}" is not a fact of this claim`) }
      else if (t.t === 'period') say(`"${t.raw}" is not a fact of this claim`);
      else if (t.t === 'banned') say(`the word "${t.raw}" is not used`);
      else if (t.t === 'ordinal') { if (!(words[k] === 'first' && (S[k + 1]?.t === 'num' || /^(shot|action|look|pass|step|contact|and|thing)$/.test(words[k + 1])))) say(`"${t.raw}" is not a fact of this claim`) }
      else if (t.t === 'score') checkScore(t);
      else if (words[k] === 'no' && S[k + 1]?.t === 'noun' && !(k === 0 && !has('tonight')) && !items.some(x => x.n === 0 && x.when === 'tonight' && means(S[k + 1].v).includes(x.what))) say(`"no ${S[k + 1].raw}" is not a fact of this claim`);
      else if ((words[k] === 'all' || words[k] === 'every') && S[k + 1] && (S[k + 1].t === 'num' || (words[k + 1] === 'of' && S[k + 2]?.side) || S[k + 1].side) && !order) {
        const a = find(k, S.length, isNoun), b = a >= 0 ? find(a + 1, S.length, isNoun) : -1;
        if (b >= 0 && !share(S[a].v, S[b].v).some(p => p.n === p.m)) say(`"${t.raw}" of those is not a fact of this claim`);
      } else if (isNoun(t) && !order && !groups.some(g => g.nounAt === k)) {
        // Who did it, when no number is given.
        const near2 = S.slice(Math.max(0, k - 2), k).some(x => /^(had|got|grabbed|scored|took|shot|won)$/.test(x.w || '')), own = S[k - 1]?.side && (S[k - 1].t === 'poss' || S[k - 1].owns) ? S[k - 1].side : null;
        const d = own || byWhom(k) || (t.voice || near2 ? subject(k, t.v, t) : null), who = new Set(items.filter(x => means(t.v).includes(x.what)).map(x => x.who));
        if (d && who.size && !who.has(d)) say(`"${t.raw}" is put on the wrong team`);
        else if (d && !who.size && t.voice) say(`"${t.raw}" is not a fact of this claim`);
      }
    });
    const winner = score && (score.us > score.opp ? 'us' : 'opp');
    S.forEach((t, k) => {
      if (/^(won|beat)$/.test(words[k]) || (t.t === 'suffer' && /^lost$/i.test(t.raw) && (['by', 'to'].includes(words[k + 1]) || S[k + 1]?.t === 'score' || /^the game/.test(S.slice(k + 1).map(x => x.raw).join(' '))))) {
        const m = find(0, k, x => x.side, true), side = m >= 0 ? S[m].side : 'us', lost = t.t === 'suffer';
        if (lost && !groups.every(g => g.nounAt < 0 || S[g.nounAt].v === 'points') ) return;
        if (!winner || (side === winner) === lost) say(`"${t.raw}" is the wrong result`);
      }
    });
    if (nouns.length) carry = nouns;

    // ---- helpers for one sentence ----
    // "turnovers by Example College": the team named right after a noun owns that noun.
    function byWhom(k) { return words[k + 1] === 'by' && S[k + 2]?.side && S[k + 2].t !== 'poss' ? S[k + 2].side : null }
    // "on 42 misses opponents would usually get about 11", "from that many chances ...": the usual figure for tonight's
    // number of chances. The chances must be tonight's (then only the like-for-like figure is right) or the usual number
    // of chances (then only the plain usual figure is right).
    function likeForLike() {
      const base = pairs[0]; if (pattern || !base) return;
      const ends = k => (S[k].t === 'sep' && /[;:()]/.test(S[k].raw)) || ['but', 'while', 'whereas', 'although', 'though', 'because', 'so', 'which', 'yet'].includes(words[k]) || (words[k] === 'and' && S[k + 1]?.t === 'team' && !S[k + 1].owns);
      const of = when => items.find(f => f.when === when && !f.expected && f.what === base.den && f.who === base.denWho)?.n;
      for (let a = 0; a < S.length;) {
        let b = a; while (b < S.length && !ends(b)) b++;
        const inside = groups.filter(g => g.a >= a && g.b < b), part = S.slice(a, b);
        if (part.some(t => t.t === 'usual' || t.w === 'would') && inside.length) {
          let mode = null, at = null, from = -1;
          for (let k = a; k < b; k++) if (/^(that|this|as|so) many$/.test(`${words[k]} ${words[k + 1]}`) || /^same number$/.test(`${words[k]} ${words[k + 1]}`) || (/^(those|these)$/.test(words[k]) && PREP.has(words[k - 1]) && S[k + 1]?.t === 'noun')) {
            const j = find(k + 1, Math.min(b, k + 4), isNoun); if (words[k + 2] === 'as' || words[k] === 'as' && find(k + 2, b, t => t.w === 'as') >= 0) continue;
            mode = 'same'; from = k; at = j; if (j >= 0 && S[j].v !== 'chances' && S[j].v !== base.den && S[j].v !== primary?.what) say(`"${S.slice(k, j + 1).map(t => t.raw).join(' ')}" is not what this claim counts`);
          }
          if (!mode) for (const g of inside) {
            const j = find(g.b + 1, Math.min(b, g.b + 3), isNoun), before = /^(about|around|roughly|just|only|your|their|the|those|these|all)$/.test(words[g.a - 1]) ? words[g.a - 2] : words[g.a - 1];
            if (g.m || g.range || g.n.pct || j < 0 || S[j].v !== base.den || !(PREP.has(before) || ['in', 'given'].includes(before)) || inside.length < 2) continue;
            if (part.some((t, k) => t.t === 'tonight' && k + a < g.a) && !part.some(t => t.w === 'would')) continue;
            const now = of('tonight'), was = of('usual'); g.chances = g.n.v !== now && was !== undefined && Math.round(was) === g.n.v && !part.some(t => t.w === 'would') ? 'usual' : 'tonight'; g.nounAt = j; mode = g.chances === 'usual' ? 'game' : 'same'; from = g.a; at = j; break;
          }
          // "opponents would usually get back about 11 of 42 misses"
          if (!mode && part.some(t => t.w === 'would')) for (const g of inside) if (g.m && g.m.v === of('tonight') && S.slice(g.b + 1, g.b + 3).some(t => isNoun(t) && t.v === base.den)) g.same = 'share';
          if (mode) for (const g of inside) {
            if (g.chances || g.m || g.n.pct || S.slice(g.a, g.rest[1]).some(t => t.t === 'rate')) continue;
            if (words[g.a - 1] === 'not') { g.fixed = 'tonight'; continue }   // "about 8 steals, not 15"
            // "17 offensive rebounds tonight and 11 usually from that many chances": tonight's own number is checked as such.
            const right = Math.min(b, groups[groups.indexOf(g) + 1]?.a ?? b);
            if (S.slice(g.b + 1, right).some(t => t.t === 'tonight') || S.slice(a, g.a).some(t => t.t === 'tonight') && !S.slice(a, g.a).some(t => t.t === 'usual' || t.w === 'would')) continue;
            const isOwn = k => k >= 0 && k !== at ? k : -1, r = isOwn(find(g.b + 1, Math.min(right, from > g.b ? from : b), isNoun)), l = r < 0 ? isOwn(find(a, g.a, (t, k) => isNoun(t) && k !== at, true)) : -1;
            g.same = mode; g.nounAt = S[g.b + 1]?.t === 'times' ? -1 : r >= 0 ? r : l;
          }
        }
        a = b + 1;
      }
    }
    // "scored 12", "scored only about 12"
    function scoredBefore(g) { let k = g.a - 1; while (/^(only|just|about|around|roughly)$/.test(words[k])) k--; return /^scor(e|ed|es|ing)$/.test(words[k]) }
    function checkChances(g) {
      const base = pairs[0], before = S[g.a - 1], owner = before?.side && (before.t === 'poss' || before.owns) ? before.side : byWhom(g.nounAt), f = items.find(i => i.when === g.chances && !i.expected && i.what === base.den && i.who === base.denWho);
      const shown = `${g.n.raw} (${S[g.nounAt].raw})`; g.when = g.chances;
      if (!f || Math.round(f.n) !== g.n.v) say(`${shown}: not the number of chances`); else if (owner && owner !== base.denWho) say(`${shown}: put on the wrong team`);
    }
    function checkSame(g) {
      nouns.push(g.nounAt >= 0 ? S[g.nounAt].v : primary.what); if (nouns.at(-1) === 'points') carryQ = primary.q;
      if (g.same === 'share') {
        const list = items.filter(f => f.expected && matches(null, f.n, g)), who = doer(g);
        if (!list.some(f => !who || f.who === who)) say(`${g.n.raw} of ${g.m.raw}: not the usual figure for that many chances`);
        return;
      }
      if (g.nounAt < 0 && scoredBefore(g) && primary.what !== 'points') return say(`${g.n.raw}: these are not points`);
      g.when = 'usual'; g.noun = g.nounAt >= 0 ? kind(g.nounAt, g) : primary?.what;
      const fits = f => f.when === 'usual' && !!f.expected === (g.same === 'same') && (g.nounAt >= 0 ? means(g.noun).includes(f.what) && (!S[g.nounAt].q || S[g.nounAt].q === f.q) : f.what === primary.what && f.who === primary.who && f.q === primary.q);
      const list = items.filter(f => fits(f) && matches(null, f.n, g)), shown = g.nounAt >= 0 ? `${g.n.raw} (${S[g.nounAt].raw})` : g.n.raw;
      if (!list.length) return say(`${shown}: not the usual figure for that many chances`);
      const who = doer(g); if (who && !list.some(f => f.who === who)) say(`${shown}: put on the wrong team`);
    }
    function kind(k, g) {
      const v = S[k].v;
      if (MADE[v] && find(Math.max(0, g.left[0]), Math.max(k, g.right[1]), t => t.t === 'made') >= 0) return MADE[v];
      return v;
    }
    function frame(g) {
      let best = null, far = 99;
      const look = (a, b, dist) => { for (let k = a; k < b; k++) if (S[k].t === 'usual' || S[k].t === 'tonight') { const d = dist(k); if (d < far || (d === far && S[k].t === 'usual')) { far = d; best = S[k].t } } };
      const x = groups.indexOf(g), next = groups[x + 1], prev = groups[x - 1];
      // Without a break between two numbers, a "usual" word belongs to the nearer one; a tie goes to the later one.
      const mineL = k => !prev || g.gapSplit || g.a - k <= k - prev.b, mineR = k => !next || g.right[1] < next.a || k - g.b < next.a - k;
      look(...g.left, k => mineL(k) ? g.a - k : 99); look(...g.right, k => mineR(k) ? k - g.b : 99);
      return best;
    }
    function quality(g) {
      const k = g.nounAt; if (S[k]?.q) return S[k].q;
      if (S.some(t => t.t === 'line') || /(from|on|off) (?:their |your |those )?(?:free throws|foul shots)/.test(said)) return 'line';
      const link = (a, b) => { for (let j = a; j < b; j++) if (/^(off|after|from|on|following|out)$/.test(words[j])) { const e = find(j + 1, Math.min(b, j + 7), isNoun); if (e >= 0 && ['steals', 'turnovers', 'oreb'].includes(S[e].v)) return S[e].v === 'oreb' ? 'second' : S[e].v } return null };
      return link(g.b + 1, groups[groups.indexOf(g) + 2]?.a ?? S.length) || link(0, g.a) || (/quick|early|fast/.test(said) ? 'quick' : null);
    }
    // The team or player a phrase at position k is about, turned round for "gave up" and the like.
    function subjectAt(k) { return find(0, k, (t, j) => t.side && t.t !== 'poss' && !t.owns && !PREP.has(words[j - 1]), true) }
    function subject(k, noun, nounTok) {
      const j = subjectAt(k); if (j < 0) return null;
      let side = S[j].side; if (side === 'other') return null;
      const between = S.slice(j + 1, k), ball = ['turnovers', 'unforced', 'possessions'].includes(noun);
      let flip = false;
      if (!ball && between.some(t => t.t === 'suffer')) flip = !flip;
      if (ball && between.some(t => t.t === 'force')) flip = !flip;
      if (noun === 'steals' && (nounTok?.voice === 'passive')) flip = !between.some(t => t.t === 'suffer') || flip;
      if (noun === 'steals' && between.some(t => t.t === 'noun' && t.v === 'turnovers' && t.voice)) flip = !flip;
      return flip ? (side === 'us' ? 'opp' : 'us') : side;
    }
    function doer(g) {
      const k = g.nounAt, before = S[g.a - 1], tok = S[k];
      if (before?.side && (before.t === 'poss' || before.owns)) return before.side;
      if (k > g.b) for (let j = k - 1; j > g.b && j >= k - 3; j--) if (S[j].side) return S[j].side;
      if (words[g.a - 1] === 'for' && S[g.a - 2]?.t === 'line') { const j = subjectAt(g.a); return j < 0 ? null : S[j].side }   // "went to the line for 12"
      const by = g.m ? -1 : find(g.b + 1, g.rest[1], (t, j) => t.side && words[j - 1] === 'by' && !(j - 2 > g.b && isNoun(S[j - 2]) && j - 2 !== k)); if (by >= 0 && !PREP.has(S[by].w)) return S[by].side;
      if (before && (before.t === 'sep' || (PREP.has(words[g.a - 1]) && words[g.a - 1] !== 'to') || words[g.a - 1] === 'and')) return null;
      if (['was', 'is', 'were'].includes(words[g.a - 1]) || /^(led|leads|leading|added|amounted|came|turned)$/.test(words[g.a - 2]) && words[g.a - 1] === 'to') return null;
      const vs = k > g.b && g.noun !== 'turnovers' ? find(k + 1, Math.min(S.length, k + 3), (t, j) => t.t === 'team' && t.side === 'us' && ['against', 'from'].includes(words[j - 1])) : -1; if (vs >= 0) return 'opp';
      if (['were', 'was', 'are', 'came'].includes(words[g.b + 1]) || (words[g.b + 1] === 'of' && ['them', 'those', 'these'].includes(words[g.b + 2]) && subjectAt(g.a) < 0)) return null;
      const verbSide = subject(Math.max(g.a, k > g.b && tok?.voice !== 'active' ? g.a : 0), g.noun, tok);
      if (verbSide) return verbSide;
      if (tok?.voice === 'active' && k > g.b) return subject(k, g.noun, tok);
      return null;
    }
    function whoIsLead(g) {
      const by = find(g.b + 1, g.rest[1], (t, j) => t.t === 'player' && words[j - 1] === 'by'); if (by >= 0) return [by];
      const j = subjectAt(g.a); if (j < 0 || S[j].t !== 'player') return null;
      const list = [j]; for (let k = j - 1; k >= 0 && (S[k].t === 'player' || words[k] === 'and' || S[k].t === 'sep'); k--) if (S[k].t === 'player') list.unshift(k);
      return list;
    }
    function playerLead(k) {
      const j = subjectAt(k); if (j < 0 || S[j].t !== 'player' || !/^(the )?most$/.test(words[k])) return false;
      const near1 = find(0, S.length, isNoun), v = near1 >= 0 ? [S[near1].v] : carry, p = S[j];
      return people.some(x => x.team === p.team && sameNo(x.no, p) && v.some(w => means(w).includes(x.what)) && people.every(y => y.team !== p.team || y.what !== x.what || y.n <= x.n));
    }
    function matches(n, fact, g) {
      const t = g.n, v = n ?? t.v;
      if (g.range) return near(fact, (t.v + g.range.v) / 2, Math.abs(g.range.v - t.v) / 2) && Math.abs(g.range.v - t.v) <= 2;
      const w1 = words[g.a - 1], w2 = words[g.a - 2], over = (w1 === 'than' && w2 === 'more') || w1 === 'over', under = (w1 === 'than' && ['fewer', 'less'].includes(w2)) || ['under', 'nearly', 'almost'].includes(w1), least = /^at least$/.test(w1), most = /^at most$/.test(w1);
      const exact = Number.isInteger(fact) ? v === fact : t.dec ? near(v, fact, 0.5 / 10 ** t.dec) : v === Math.round(fact);
      const compared = w1 === 'than' && groups.indexOf(g) > 0;
      if (over && g.noun !== 'games' && !compared) return fact > v && v >= fact * 0.6;
      if (under && !compared) return fact < v && v - fact <= Math.max(1, v * 0.05);
      if (least) return fact >= v && v >= fact * 0.6; if (most) return fact <= v && v <= fact * 1.4 + 1;
      return exact;
    }
    // Pairs that link two kinds of thing, for shares and "n of m".
    function share(a, b) {
      return pairs.filter(p => (p.when === 'tonight' || p.when === 'pattern') && ((means(a).includes(p.den) && (!b || means(b).includes(p.num))) || (b && means(b).includes(p.den) && means(a).includes(p.num))));
    }
    function checkGroup(g, x) {
      const text = g.m ? `${g.n.raw} of ${g.m.raw}` : g.range ? `${g.n.raw} to ${g.range.raw}` : g.n.pct ? `${g.n.raw}%` : g.n.raw, shown = g.nounAt >= 0 ? `${text} (${S[g.nounAt].raw})` : text;
      const bad = why => say(`${shown}: ${why}`), next = S[g.b + 1], prev = S[g.a - 1];
      if (pattern && g.when === 'tonight' && S.slice(...g.left).concat(S.slice(...g.right)).some(t => t.t === 'tonight')) return bad('a pattern is not about tonight');
      const made = S.slice(...g.left).some(t => t.t === 'made'), known = words[g.b + 1] === 'of' && ['them', 'those', 'these'].includes(words[g.b + 2]) ? [...S.slice(0, g.a).filter(isNoun).map(t => t.v), ...carry] : nouns.length ? nouns : carry.length ? carry : primary ? [primary.what] : [];
      const wants = g.noun ? [g.noun] : made ? known.map(w => MADE[w] || w) : known, fits = what => wants.some(w => means(w).includes(what));
      if (g.noun === 'games' && !g.m) return [facts.earlierGames, facts.patternGames, pattern ? null : 1].some(v => v && v === g.n.v) && !(g.n.v === 1 && pattern) ? null : bad('not the number of games');
      if (g.noun === 'games' && g.m) return bad('no such count of games');
      // Margin of the game.
      if (words[g.a - 1] === 'by' && /\b(won|win|lost|beat)\b/.test(said) && score && g.n.v === Math.abs(score.us - score.opp)) return;
      const doing = doer(g), wrongTeam = who => doing && doing !== 'other' && who && doing !== who;
      const frameOk = w => pattern ? w === 'pattern' : w === g.when;

      // Players.
      const lead = whoIsLead(g);
      if (lead) {
        const ps = lead.map(k => S[k]);
        if (g.when === 'usual') return bad('no usual figure for a player');
        const inSentence = S.filter(t => t.t === 'player');
        if (links.length && inSentence.length === 2) {
          const [a, b] = /\b(from|by)\b/.test(said) ? [inSentence[1], inSentence[0]] : inSentence;
          return links.some(l => sameNo(l.from, a) && sameNo(l.to, b) && l.n === g.n.v) && (!g.m || g.m.v === facts.of || g.m.v === facts.tonight) ? null : bad('not what these two players did');
        }
        const own = p => people.filter(f => f.team === p.team && sameNo(f.no, p) && fits(f.what) && !wrongTeam(f.who)).map(f => f.n), v = g.n.v;
        const mine = groups.filter(o => { const l = whoIsLead(o); return l && l.join() === lead.join() });
        let ok;
        if (ps.length === 1) ok = own(ps[0]).includes(v);
        else if (has('combined', 'together')) ok = wants.some(w => ps.reduce((s, p) => s + (people.find(f => f.team === p.team && sameNo(f.no, p) && means(w).includes(f.what))?.n || 0), 0) === v);
        else if (mine.length === ps.length) ok = own(ps[mine.indexOf(g)]).includes(v); else ok = ps.every(p => own(p).includes(v));
        if (ok && g.m) ok = items.some(f => f.when === 'tonight' && f.n === g.m.v && fits(f.what));
        return ok ? null : bad(`not what ${ps.map(p => p.raw).join(' and ')} did`);
      }

      // Differences: "10 more than usual", "up 10".
      const dirAfter = next?.t === 'dir' && !['up', 'down'].includes(next.w) ? next : null, dirBefore = prev?.t === 'dir' && !['than'].includes(prev.w) ? prev : words[g.a - 1] === 'by' && S.slice(0, g.a).some(t => t.t === 'dir') ? S.slice(0, g.a).reverse().find(t => t.t === 'dir') : null, dir = dirAfter || dirBefore;
      if (dir && !g.m && (dirAfter || !(prev.t === 'dir' && ['more', 'fewer', 'less'].includes(prev.w)))) {
        const sign = SIGN(dir), set = wants.flatMap(w => both(w)).filter(z => !g.q || z.item.q === g.q);
        const right = z => { const d = Math.abs(z.now - z.was); return g.n.pct ? near(100 * d / z.was, g.n.v, 1) : near(d, g.n.v, g.n.dec ? 0.05 : 0.5) || (!g.n.dec && Math.abs(z.now - Math.round(z.was)) === g.n.v) };
        return set.some(z => right(z) && (sign === null || sign === Math.sign(z.now - z.was))) ? null : bad('not the difference from usual');
      }

      // Shares and rates.
      const rate = S.slice(g.a, g.rest[1]).some(t => t.t === 'rate'), hundred = S.slice(g.a, g.rest[1]).some(t => t.t === 'rate' && /100|hundred/.test(t.w));
      const inPair = p => frameOk(p.when) && (g.owner ? p.denWho === g.owner || !p.denWho : true) && !(p.den !== 'points' && p.denWho && g.nounAt >= 0 && S[g.nounAt - 1]?.side && (S[g.nounAt - 1].t === 'poss' || S[g.nounAt - 1].owns) && p.den === S[g.nounAt].v && S[g.nounAt - 1].side !== p.denWho);
      const part = S[g.nounAt]?.part, onto = g.m && g.nounAt > g.b && ['on', 'for', 'at', 'came', 'were'].includes(words[g.a - 1]) || g.m && /^(just|only|about)$/.test(words[g.a - 1]) && words[g.a - 2] === 'on' ? find(from2(g), g.a, isNoun, true) : -1;   // "layups on 11 of 31 shots"
      const named = p => {
        if (made && g.m && !/Made$|^(baskets|assists|points)$/.test(p.num)) return false;   // taken is not made
        if (part && p.den === 'chances' && p.num !== part) return false;
        if (onto >= 0 && S[onto].v !== g.noun && !means(S[onto].v).includes(p.num)) return false;
        const den = g.noun, num = g.noun2; if (!den) return true;
        const is = (w, f) => means(w).includes(f) || MADE[w] === f && S.some(t => t.t === 'made') || w === f;
        if (g.noun2) return (is(den, p.den) && is(num, p.num)) || (is(den, p.num) && is(num, p.den) && !g.m);
        return is(den, p.den) || is(den, p.num);
      };
      if (g.m || g.n.pct || rate || (g.n.dec > 0 && g.n.v < 2 && !g.noun)) {
        const held = g.nounAt > g.b && S.slice(g.b + 1, g.nounAt).find(t => t.side && (t.t === 'poss' || t.owns));   // "79% of your turnovers"
        const val = p => p.n / p.m, subj = held ? null : doing;
        const ok = pairs.some(p => {
          if (!inPair(p) || !p.m) return false;
          const lostTo = p.num === 'steals' && p.den === 'turnovers' ? subjectAt(g.a) : -1;   // "you lost 15 of 19 turnovers to steals"
          if (lostTo >= 0 && S.slice(lostTo, g.a).some(t => t.t === 'suffer')) { if (S[lostTo].side !== p.denWho) return false }
          else if (subj && (subj !== g.owner || /^[od]reb$/.test(p.num)) && p.numWho && subj !== p.numWho && !(prev?.side)) { const j = subjectAt(g.a); const sameAsOwner = g.owner && !/^[od]reb$/.test(p.num) && j >= 0 && S[j].side === g.owner && !S.slice(j, g.a).some(t => t.t === 'suffer'); if (!sameAsOwner) return false }
          if (!named(p)) return false;
          if (g.m) return g.every && g.m.v <= 10 && g.m.v !== p.m ? near(val(p), g.n.v / g.m.v, 0.05) : p.when === 'usual' ? near(p.n, g.n.v, 0.5) && near(p.m, g.m.v, 0.5) : p.n === g.n.v && p.m === g.m.v;
          if (g.n.pct) return near(100 * val(p), g.n.v, 0.5 / 10 ** (g.n.dec || 0));
          return hundred ? near(100 * val(p), g.n.v, 0.5) : near(val(p), g.n.v, 0.5 / 10 ** (g.n.dec || 0));
        });
        return ok ? null : bad(g.m ? 'not a pair of numbers in this claim' : 'not a share or rate in this claim');
      }

      // Plain counts.
      const guess = /\b(would|that many|those chances|same number)\b/.test(said);
      const found = items.filter(f => frameOk(f.when) && fits(f.what) && matches(null, f.n, g) && (!f.expected || guess));
      const teamOk = found.filter(f => f.what === 'chances' || f.what === 'seconds' || !wrongTeam(f.who));
      if (!found.length) {
        const other = items.some(f => fits(f.what) && matches(null, f.n, g));
        return bad(other ? `that is not ${g.when === 'usual' ? 'the usual' : "tonight's"} figure` : 'not a fact of this claim');
      }
      if (!teamOk.length) return bad('put on the wrong team');
      if (teamOk[0].what === 'points' && !pattern) {
        const q = teamOk.map(f => f.q);
        if (g.q ? !q.includes(g.q) : g.when === 'tonight' && !q.includes('total') && !(g.nounAt < 0 && q.includes(carryQ)) && !/\b(into|those|them|these|that|it|cost|led|meant)\b/.test(said)) return bad('these points came another way');
      }
    }
    function from2(g) { return groups[groups.indexOf(g) - 1]?.b + 1 || 0 }
    function SIGN(t) {
      if (/^(more|above|higher|increase|rose|risen|jumped|climbed|up)/.test(t.w)) return 1;
      if (/^(fewer|less|below|lower|decrease|fell|drop|down)/.test(t.w)) return -1;
      return null;   // better, worse
    }
    function checkDirection(t, k) {
      const w = t.w, before = words[k - 1], after = words[k + 1];
      if (w === 'up' || w === 'down') {
        const verb = /^(give|gives|gave|giving|given|end|ended|set|sets|setting|show|showed|pick|picked|step|stepped|catch|caught|back|line|lined|come|came|turn|turned|clean|cleaned|match|matched|hold|follow|followed|build|make|made|add|adds|added|wind|speed|slow|slowed|settle|knock|get|got|move|put|pull|pulled|close|closed|open|opened|sit|stand|stay|keep|look|wrap|tighten|shut|lock)$/;
        if (verb.test(before) || S[k - 1]?.t === 'made' || S[k - 1]?.t === 'suffer' || verb.test(words[k - 2]) && !['cut', 'keep', 'bring'].includes(words[k - 2]) || /^(the|low|top|front|there|and|against|court|floor)$/.test(after)) return;
      }
      if (['even', 'no', 'any'].includes(before) && w === 'less') return;
      if (before === 'than' || (after === 'than' && S[k + 2]?.t === 'num' && !groups.some(g => g.a < k))) return;   // "more than 10" is checked with its number
      if (after === 'than' && (S[k + 2]?.t === 'frac' || S[k + 2]?.t === 'mult')) return;
      const care = S[k + 1]?.t === 'word' && !AFTER.has(after) && after !== 'often';                         // "more careful"
      let at = find(k + 1, Math.min(S.length, k + 4), isNoun); if (at < 0) at = find(0, k, isNoun, true); if (at < 0) at = find(k + 1, S.length, isNoun);
      const what = at >= 0 ? [S[at].v] : carry.length ? carry : primary ? [primary.what] : [], sign = SIGN(t), betterWorse = sign === null ? (/^(better|improved)/.test(w) ? 1 : -1) : null;
      if (order && !(after === 'than' && S.some(x => x.t === 'team' && x.side === 'us'))) {
        if (betterWorse !== null) { if (betterWorse < 0) say(`"${t.raw}" points the wrong way`); return }
        if (care || at < 0) return;
        const want = wanted(what[0]); if (S.some(x => x.t === 'suffer') && want.size > 1) return;
        if (want.size ? !want.has(sign) : true) say(`"${t.raw} ${S[at].raw}" points the wrong way`);
        return;
      }
      const flip = find(0, k, x => x.t === 'usual', true) >= 0 && !S.slice(k).some(x => x.w === 'than') && !groups.some(g => g.a === k - 1);
      if (pattern) { const quickBad = facts.bad === 'quick'; if (betterWorse === null || !/quick|early|first/.test(said) || (betterWorse > 0) === quickBad) say(`"${t.raw}" cannot be checked`); return }
      if (betterWorse !== null) { if (!claim.baseline) say(`"${t.raw}" cannot be checked`); else if ((betterWorse > 0) !== (good !== flip)) say(`"${t.raw}" points the wrong way`); return }
      const all = new Set(what.flatMap(v => [...signs(v)]));
      if (care && at < 0) return say(`"${t.raw} ${S[k + 1].raw}" cannot be checked`);
      if (!all.size) return say(`"${t.raw}" cannot be checked`);
      if (!all.has(flip ? -sign : sign)) say(`"${t.raw}" points the wrong way`);
    }
    function checkShare(t, k) {
      const right = find(k + 1, S.length, isNoun), left = find(0, k, isNoun, true), what = right >= 0 ? [S[right].v] : left >= 0 ? [S[left].v] : carry.length ? carry : primary ? [primary.what] : [];
      const w1 = words[k - 1], w2 = words[k - 2], over = (w1 === 'than' && w2 === 'more') || w1 === 'over', under = (w1 === 'than' && ['less', 'fewer'].includes(w2)) || w1 === 'under', almost = ['nearly', 'almost'].includes(w1);
      const ofGroup = t.t === 'share' || (t.t === 'frac' && !/^(as|what)$/.test(words[k + 1]) && t.w !== 'halved' && S[k + 1]?.t !== 'usual' && S[k + 2]?.t !== 'usual');
      if (ofGroup) {
        const b = right >= 0 ? find(right + 1, S.length, isNoun) : -1, target = t.t === 'share' ? 0.5 : FRACTION(t.w), v = right >= 0 ? S[right].v : null;
        const list = v ? share(v, b >= 0 ? S[b].v : null).filter(p => b < 0 || means(v).includes(p.den)) : what.flatMap(w => pairs.filter(p => p.when === 'tonight' && means(w).includes(p.num)));
        const owner = right > 0 && S[right - 1].side; const use = list.filter(p => !owner || !p.denWho || p.denWho === owner);
        const ok = p => { const r = p.n / p.m; return t.t === 'share' ? r > (/all/.test(t.w) ? 0.85 : 0.5) : over ? r > target : under ? r < target : almost ? r < target + 0.01 && r > target - 0.08 : near(r, target, 0.04) };
        if (!use.some(ok)) say(`"${t.raw}" is not a share in this claim`);
        return;
      }
      const m = t.k ?? (/^(twice|double)/.test(t.w) ? 2 : /^triple/.test(t.w) ? 3 : 0.5), list = what.flatMap(w => both(w));
      const ok = z => { const r = z.now / z.was; return over ? r > m && r < m * 1.6 : under ? r < m && r > m * 0.6 : almost ? r <= m * 1.02 && r >= m * 0.8 : near(r, m, m * 0.13) };
      if (!list.some(ok)) say(`"${t.raw}" does not match the usual figure`);
    }
    function checkScore(t) {
      if (!score || !((t.a === score.us && t.b === score.opp) || (t.a === score.opp && t.b === score.us))) say(`"${t.raw}" is not the score`);
    }
    function checkNames(S) {
      const title = S.filter(t => /^[A-Z]/.test(t.raw)).length > S.length * 0.6 && S.length > 2;
      S.forEach((t, k) => {
        if (t.t === 'player') {
          const known = people.some(f => f.team === t.team && sameNo(f.no, t)) || (t.team === us && links.some(l => sameNo(l.from, t) || sameNo(l.to, t)));
          if (!known) say(`"${t.raw}" is not in this claim`);
        }
        if (t.t !== 'word' || t.known || !/^[A-ZÀ-Þ]/.test(t.raw) || t.w === 'i') return;
        const start = k === 0 || S[k - 1].raw === ':', follows = S[k + 1], verb = follows && (follows.t === 'suffer' || follows.t === 'made' || follows.voice || /^(got|had|took|grabbed|scored|won|beat|shot|and|were|was|has|have|turned|stole|did|to)$/.test(follows.w || ''));
        if (PLAIN.has(t.w) || PLAIN.has(t.w.replace(/'s$/, ''))) return;
        if (start && !verb && !title) return;
        say(`unknown name "${t.raw}"`);
      });
    }
  }
}
const FRACTION = w => { const m = /^(two|three|a|one)[- ](third|quarter|fourth|fifth)/.exec(w); return m ? { a: 1, one: 1, two: 2, three: 3 }[m[1]] / { third: 3, quarter: 4, fourth: 4, fifth: 5 }[m[2]] : 0.5 };
