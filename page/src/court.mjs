// Draws one play on a half court and animates it from the event record. Feet, basket at 0,0.
import { isUnknown } from '#engine/measures.mjs';
import { esc } from './plays.mjs';
const tag = no => isUnknown(no) ? '?' : no, said = no => isUnknown(no) ? 'A player we could not identify' : `Number ${no}`;
const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}, p) => { const x = document.createElementNS(NS, n); for (const k in a) x.setAttribute(k, a[k]); if (p) p.appendChild(x); return x; };
const mix = (a, b, t) => a + (b - a) * t;
const part = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const ease = t => t * t * (3 - 2 * t);
const go = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
const RIM = { x: 0, y: 0 };
function rand(id) { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ h >>> 15, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }; }
const keepIn = p => ({ x: Math.max(-23, Math.min(23, p.x)), y: Math.max(-2.5, Math.min(31, p.y)) });
const away = (p, d, R) => { for (let i = 0; i < 12; i++) { const a = R() * Math.PI * 2, q = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d }, k = keepIn(q); if (k.x === q.x && k.y === q.y && Math.hypot(q.x, q.y) > 5) return q; } return keepIn({ x: p.x > 0 ? p.x - d : p.x + d, y: p.y + 3 }); };

export function courtLines(svg) {
  const g = el('g', { class: 'lines' }, svg);
  el('path', { d: 'M-25-5.25H25V34M-25-5.25V34' }, g);
  el('path', { d: 'M-6-5.25V13.75H6V-5.25' }, g);
  el('circle', { cx: 0, cy: 13.75, r: 6 }, g);
  el('path', { d: 'M-21.65-5.25V4.68A22.15 22.15 0 0 0 21.65 4.68V-5.25' }, g);
  el('path', { d: 'M-3-1.25H3', class: 'board' }, g);
  el('circle', { cx: 0, cy: 0, r: .85, class: 'rim' }, g);
}

// Whether the record says where the play happened. Only shots and free throws do.
export const spotKnown = e => e.type === 'ft' || (e.type === 'shot' && !!e.loc);

function scene(e) {
  const R = rand(e.id), men = [], paths = [];
  const man = (no, mine, at) => { const m = { no, mine, at }; men.push(m); return m; };
  if (e.type === 'shot' || e.type === 'ft') {
    const S = e.type === 'ft' ? { x: 0, y: 14.6 } : keepIn(e.loc || { x: 0, y: 12 });
    const from = e.type === 'ft' ? S : away(S, 4, R), P = e.assist ? away(S, 13, R) : null, out = { x: (R() < .5 ? -1 : 1) * (4 + R() * 3), y: 5 + R() * 3 };
    const near = Math.hypot(S.x, S.y) < 5 ? keepIn({ x: S.x + (S.x < 0 ? -1.2 : 1.2), y: S.y + 1.6 }) : S;
    man(e.player, true, t => go(from, near, ease(part(t, 0, .34))));
    if (P) { man(e.assist, true, () => P); paths.push({ a: P, b: near, pass: true, at: .16 }); }
    paths.push({ a: near, b: RIM, at: .5 });
    return { men, paths, ball: t => {
      if (t < .5) { const h = go(from, near, ease(part(t, 0, .34))); return P ? go(P, h, ease(part(t, .16, .36))) : h; }
      if (t < .8) { const k = part(t, .5, .8); return { ...go(near, RIM, k), s: 1 + Math.sin(k * Math.PI) * .7 }; }
      const k = part(t, .8, 1); return e.made ? { x: 0, y: k * 2.6 } : go(RIM, out, ease(k)); } };
  }
  if (e.type === 'rebound') {
    const at = keepIn({ x: (R() < .5 ? -1 : 1) * (3 + R() * 6), y: 3 + R() * 6 }), from = away(at, 5, R);
    man(e.player ?? 'T', true, t => go(from, at, ease(part(t, .1, .6)))); paths.push({ a: RIM, b: at, at: .15 });
    return { men, paths, ball: t => ({ ...go(RIM, at, ease(part(t, .15, .65))), s: 1 + Math.sin(part(t, .15, .65) * Math.PI) * .6 }) };
  }
  if (e.type === 'turnover') {
    const H = keepIn({ x: (R() - .5) * 34, y: 12 + R() * 12 });
    if (e.steal) {
      const s = H.x > 0 ? -1 : 1, D0 = keepIn({ x: H.x + s * 7, y: H.y + 3 }), D1 = { x: H.x + s * 3.8, y: H.y + .5 }, D2 = { x: H.x + s * 7, y: 30.5 };
      const d = t => t < .5 ? go(D0, D1, ease(part(t, .1, .45))) : go(D1, D2, ease(part(t, .58, 1)));
      man(e.player, true, () => H); man(e.steal, false, d); paths.push({ a: D1, b: D2, at: .58 });
      return { men, paths, ball: t => t < .58 ? go(H, D1, ease(part(t, .42, .56))) : d(t) };
    }
    const out = { x: H.x > 0 ? 24.6 : -24.6, y: H.y + 5 };
    man(e.player, true, () => H); paths.push({ a: H, b: out, at: .4 });
    return { men, paths, ball: t => go(H, out, ease(part(t, .4, .85))) };
  }
  const F = keepIn({ x: (R() - .5) * 26, y: 6 + R() * 12 }), V = { x: F.x + 3.9, y: F.y };
  man(e.player ?? 'T', true, t => go({ x: F.x - 5, y: F.y + 4 }, F, ease(part(t, .1, .6)))); man('', false, () => V);
  return { men, paths, ball: () => ({ x: V.x + 1.6, y: V.y + 1.8 }) };
}

// blue: is the event's team ours. Returns {replay, stop}.
export function drawPlay(host, e, ours, label) {
  host.textContent = '';
  const svg = el('svg', { viewBox: '-26 -6 52 40', role: 'img', 'aria-label': label }, host);
  courtLines(svg);
  const sc = scene(e);
  const lines = sc.paths.map(p => ({ p, n: el('path', { class: 'path' + (p.pass ? ' pass' : '') }, svg) }));
  const men = sc.men.map(m => {
    const g = el('g', { class: m.mine === ours ? 'us' : 'opp' }, svg);
    el('circle', { r: 2 }, g); el('text', { 'text-anchor': 'middle', y: .72 }, g).textContent = tag(m.no); return { m, g };
  });
  const ball = el('circle', { class: 'ball', r: .95 }, svg);
  const draw = t => {
    for (const { m, g } of men) { const p = m.at(t); g.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`); }
    for (const { p, n } of lines) { const q = go(p.a, p.b, ease(part(t, p.at, p.at + .3))); n.setAttribute('d', t > p.at ? `M${p.a.x} ${p.a.y}L${q.x} ${q.y}` : ''); }
    const b = sc.ball(t), near = sc.men.some(m => { const q = m.at(t); return Math.hypot(q.x - b.x, q.y - b.y) < 2.4; });
    ball.setAttribute('cx', b.x + (near ? 2.1 : 0)); ball.setAttribute('cy', b.y + (near ? 1.5 : 0)); ball.setAttribute('r', .95 * (b.s || 1));
  };
  let raf = 0;
  const stop = () => cancelAnimationFrame(raf);
  const replay = () => {
    stop();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(1);
    const t0 = performance.now(), tick = now => { const t = Math.max(0, Math.min(1, (now - t0) / 2600)); draw(t); if (t < 1) raf = requestAnimationFrame(tick); };
    draw(0); raf = requestAnimationFrame(tick);
  };
  replay();
  return { replay, stop };
}

// Small picture for "Keep doing this": who passes to whom most.
export function assistDrawing(from, to, n) {
  return `<svg class="assist" viewBox="0 0 320 112" role="img" aria-label="${esc(said(from))} passes to ${esc(said(to).replace(/^[AN]/, c => c.toLowerCase()))} for ${n} baskets, more than any other pair">
<path d="M20 104V60a140 140 0 0 1 280 0v44M122 104V34h76v70" class="al"/><path d="M84 66H214" class="ap"/><path d="M206 58l13 8-13 8" class="ah"/>
<circle cx="60" cy="66" r="24" class="aus"/><text x="60" y="74">${esc(tag(from))}</text><circle cx="248" cy="66" r="24" class="aus"/><text x="248" y="74">${esc(tag(to))}</text></svg>`;
}
