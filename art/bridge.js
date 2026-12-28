// The bridge from the end of the concept film, settled and without words. Drawn by hand in code: no photo, no outside art.
// draw(canvas, o) paints one picture. o.f is the zoom, o.cx and o.hy are where the camera looks and where the horizon sits, all in pixels.
const { sin, cos, PI, min, max, abs, pow, hypot, round } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = x => min(1, max(0, x));
const chance = n => { const v = sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }; // the same picture every time

const SPAN = 90, SIDE = 34, TOP = 22.7, DECK = 6.7, WIDE = 1.7; // the bridge, in its own units
const CAM = { x: -30, y: 4.6, z: -55 }, L = hypot(70, 55), DX = 70 / L, DZ = 55 / L, SHIFT = -4.8;
const cableY = x => x < 0 ? lerp(TOP, DECK + .6, pow(-x / SIDE, .92)) : x > SPAN ? lerp(TOP, DECK + .6, pow((x - SPAN) / SIDE, .92)) : DECK + 1.5 + (TOP - DECK - 1.5) * pow((x - SPAN / 2) / (SPAN / 2), 2);

function puff(w, h, seed, n, rgb) {
  const c = new OffscreenCanvas(w, h), q = c.getContext('2d');
  for (let i = 0; i < n; i++) {
    const x = w * (.14 + .72 * chance(seed + i * 3.1)), y = h * (.32 + .38 * chance(seed + i * 5.7 + 1)), r = h * (.12 + .18 * chance(seed + i * 7.3 + 2)), l = q.createRadialGradient(x, y, 0, x, y, r);
    l.addColorStop(0, `rgba(${rgb},.34)`); l.addColorStop(1, `rgba(${rgb},0)`); q.fillStyle = l; q.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  return c;
}
const FOG = [puff(1100, 420, 1, 130, '246,247,245'), puff(1100, 420, 50, 130, '246,247,245'), puff(1100, 420, 90, 110, '255,232,208')];

export function draw(canvas, o) {
  const { width: W, height: H } = canvas, g = canvas.getContext('2d'), { f, cx, hy, sun, k = f / 1700 } = o;
  const down = (y0, y1, stops) => { const l = g.createLinearGradient(0, y0, 0, y1); for (const [a, c] of stops) l.addColorStop(a, c); return l; };
  const at = (x, y, z) => { const X = x - CAM.x - SHIFT, Z = z - CAM.z, d = X * DX + Z * DZ; return [cx + f * (X * DZ - Z * DX) / d, hy - f * (y - CAM.y) / d, f / d]; };
  const shape = (p, c) => { g.fillStyle = g.strokeStyle = c; g.lineWidth = .8; g.beginPath(); for (const q of p) g.lineTo(q[0], q[1]); g.closePath(); g.fill(); g.stroke(); };
  const line = (a, b, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
  g.lineCap = g.lineJoin = 'round';

  // Sky, sun, water.
  if (!o.water) {
    g.fillStyle = down(0, hy, [[0, '#2F5FB8'], [.38, '#7FA8E4'], [.7, '#F3C9A6'], [.9, '#FFD9A8'], [1, '#FFE9CC']]); g.fillRect(0, 0, W, hy + 2);
    const s = g.createRadialGradient(...sun, 10 * k, ...sun, 560 * k); for (const [a, c] of [[0, 'rgba(255,250,232,1)'], [.07, 'rgba(255,240,205,.95)'], [.2, 'rgba(255,226,176,.45)'], [1, 'rgba(255,240,215,0)']]) s.addColorStop(a, c); g.fillStyle = s; g.fillRect(0, 0, W, hy + 2);
  }
  const deep = max(H - hy, 1);
  g.fillStyle = down(hy, H, [[0, '#F6D6B6'], [.12, '#96C4D4'], [.6, '#4A88A8'], [1, '#2E648A']]); g.fillRect(0, hy, W, H - hy);
  for (let i = 0; i < 260 * W / 1920; i++) {
    const d = pow(chance(i + 400), 1.3), y = hy + 12 * k + d * deep, w = (14 + 95 * d) * (.5 + chance(i + 409)) * k, x = chance(i + 403) * W;
    g.globalAlpha = .28 + .4 * abs(sin(i * 2.1)); g.strokeStyle = i % 3 ? '#DDF0F4' : '#1F5C7E'; g.lineWidth = (1.2 + 3 * d) * k; g.beginPath(); g.moveTo(x - w / 2, y); g.quadraticCurveTo(x, y - (2 + 4 * d) * k, x + w / 2, y); g.stroke();
  }
  g.globalAlpha = 1;
  const cloud = (x, y, s, a, i) => { g.globalAlpha = a; g.drawImage(FOG[i % 3], x, y - 210 * s, 1100 * s, 420 * s); g.globalAlpha = 1; };
  const bank = (y, s, a, i0) => { for (let i = 0; i * 572 * s < W + 1100 * s; i++) cloud(i * 572 * s - 700 * s + chance(i + i0) * 200 * s, y + chance(i + i0 + 5) * 40 * k, s, a, i + i0); };

  if (!o.water) {
    // Hills, then fog on the water behind the bridge.
    const hill = (x0, x1, h, c, s) => { g.fillStyle = c; g.beginPath(); g.moveTo(x0, hy + 3); for (let i = 0; i <= 80; i++) { const u = i / 80, e = pow(sin(PI * clamp(u * .62)), .8); g.lineTo(lerp(x0, x1, u), hy + 2 - h * k * e * min(1, (1 - u) * 3.5) * (.86 + .1 * sin(u * 9 + s) + .05 * sin(u * 23 + s * 2))); } g.lineTo(x1, hy + 3); g.fill(); };
    const far = at(SPAN, 0, 0)[0];
    hill(far - 400 * k, far + 1300 * k, 235, '#A6B0D0', 1); hill(far - 160 * k, far + 1500 * k, 190, '#7583B0', 4); hill(cx - 1980 * k, cx - 750 * k, 70, '#B9BCD4', 2);
    bank(hy - 8 * k, .7 * k, .75, 3);

    // The far tower and cable, the deck, the near tower and cable.
    const box = (x0, x1, y0, y1, z0, z1, front, side) => { shape([at(x0, y0, z0), at(x0, y1, z0), at(x0, y1, z1), at(x0, y0, z1)], side); shape([at(x0, y0, z0), at(x1, y0, z0), at(x1, y1, z0), at(x0, y1, z0)], front); };
    const tower = (x, front, side, light) => {
      const leg = z => { for (const [r, y0, y1] of [[.95, -1, 7], [.8, 7, 12.2], [.68, 12.2, 17], [.56, 17, TOP]]) { box(x - r, x + r, y0, y1, z - r * .62, z + r * .62, front, side); box(x - r * .42, x + r * .42, y0, y1, z - r * .62 - .02, z - r * .6, light, side); } };
      g.save(); g.beginPath(); g.rect(0, 0, W, at(x, 0, -WIDE)[1]); g.clip();
      leg(WIDE); for (const [a, b] of [[8.9, 10.1], [13.2, 14.3], [17.4, 18.4], [21.2, 22.3]]) box(x - .42, x + .42, a, b, -WIDE, WIDE, front, side);
      for (const [a, b] of [[-1, 2.6], [2.6, 6.2]]) for (const s of [1, -1]) { const p = at(x, a, -WIDE * s); line(p, at(x, b, WIDE * s), .42 * p[2], side); }
      leg(-WIDE); g.restore();
    };
    const cable = (z, c, w) => { let last = null; for (let x = -30; x <= SPAN + SIDE; x += .75) { const p = at(x, cableY(x), z); if (last) line(last, p, max(1.4 * k, w * p[2]), c); last = p; } };
    const ropes = (z, c) => { for (let x = -30; x <= SPAN + SIDE - 2; x += 2.25) if (abs(x) >= 1 && abs(x - SPAN) >= 1) { const p = at(x, cableY(x), z); line(p, at(x, DECK, z), max(k, .075 * p[2]), c); } };
    tower(SPAN, '#D9694A', '#B2513F', '#E27E5E'); cable(WIDE, '#A8402E', .24); ropes(WIDE, 'rgba(150,62,48,.6)');
    for (let x = -29; x < SPAN + SIDE + 600; x += 3) {
      const t = clamp((x + 20) / 170), c = `rgb(${round(lerp(178, 205, t))},${round(lerp(52, 98, t))},${round(lerp(38, 76, t))})`, z = -WIDE, a = at(x, DECK - 1, z), b = at(x + 1.5, DECK + .1, z), d = at(x + 3, DECK - 1, z), w = max(k, .12 * a[2]);
      shape([at(x, DECK - 1.1, z), at(x + 3, DECK - 1.1, z), at(x + 3, DECK + .25, z), at(x, DECK + .25, z)], c); line(a, b, w, 'rgba(84,20,14,.55)'); line(b, d, w, 'rgba(84,20,14,.55)');
    }
    tower(0, '#C8412B', '#8E2A1E', '#DB5538'); ropes(-WIDE, '#B5432E'); cable(-WIDE, '#D24A2E', .34);
    bank(hy + 70 * k, k, .8, 1);
    for (const [x, s] of [[0, 1], [SPAN, .5]]) { // fog around each tower's foot
      const p = at(x, 0, -WIDE), r = 330 * k * s; g.save(); g.translate(p[0], p[1] + 6 * k * s); g.scale(1, .42); const l = g.createRadialGradient(0, 0, 0, 0, 0, r);
      l.addColorStop(0, 'rgba(248,241,232,1)'); l.addColorStop(.35, 'rgba(248,241,232,.9)'); l.addColorStop(1, 'rgba(248,241,232,0)'); g.fillStyle = l; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore();
    }
  }
  for (const [x, y, s, a, i] of o.clouds ?? []) cloud(x * W, y * H, s * k, a, i);
  if (o.into) { g.fillStyle = down(o.into[0] * H, o.into[1] * H, [[0, 'rgba(246,247,245,0)'], [1, 'rgba(246,247,245,1)']]); g.fillRect(0, min(...o.into) * H, W, H); }
}
// Drifting clouds on nothing, twice the same side by side, so they can move without a seam.
export function drift(canvas) {
  const { width: W, height: H } = canvas, g = canvas.getContext('2d');
  [[.02, .3, .8], [.36, .55, 1], [.7, .35, .9]].forEach(([x, y, s], i) => { for (const far of [-1, 0, 1]) { g.globalAlpha = .75; g.drawImage(FOG[i % 2], (x + far) * W, y * H - 105 * s, 550 * s, 210 * s); } });
}
