// Paints the pictures the pages use. Run after changing art/bridge.js: node art/make.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const here = import.meta.dirname, web = path.join(here, '../apps/web/src/app/art'), demo = path.join(here, '../page/src');
const PICTURES = [
  // The front page, for wide and for tall screens.
  { to: `${web}/bridge-wide.webp`, w: 2400, h: 1350, q: .8, f: 1820, cx: 1270, hy: 594, sun: [1262, 225], clouds: [[.02, .5, .55, .8, 0], [.62, .48, .5, .75, 1], [.0, .72, .6, .75, 1], [.3, .66, .7, .9, 0], [.74, .75, .6, .75, 0]] },
  { to: `${web}/bridge-tall.webp`, w: 1080, h: 1920, q: .8, f: 1430, cx: 640, hy: 760, sun: [600, 330], clouds: [[-.3, .43, .8, .8, 0], [.4, .44, .7, .8, 1], [-.1, .52, 1, .9, 1], [.3, .6, .9, .85, 0], [-.4, .72, .9, .55, 0]] },
  // The top of every other page, ending in the page's own colour.
  { to: `${web}/bridge-top.webp`, w: 2400, h: 440, q: .8, f: 1080, cx: 900, hy: 385, sun: [920, 120], into: [.82, .99] },
  { to: `${demo}/bridge-top.webp`, w: 1600, h: 293, q: .74, f: 720, cx: 600, hy: 257, sun: [613, 80], into: [.82, .99] },
  // The bay, under every other page.
  { to: `${web}/bay.webp`, w: 2400, h: 420, q: .75, f: 1700, cx: 0, hy: 0, water: true, clouds: [[.1, .5, .8, .6, 0], [.6, .6, .9, .6, 1]], into: [.55, 0] },
  { to: `${demo}/bay.webp`, w: 1600, h: 280, q: .7, f: 1000, cx: 0, hy: 0, water: true, into: [.55, 0] },
  { to: `${web}/clouds.webp`, w: 1600, h: 400, q: .6, drift: true },
];
const browser = await chromium.launch(), page = await browser.newPage();
await page.route('http://art/**', r => r.fulfill(r.request().url().endsWith('.js') ? { contentType: 'text/javascript', body: readFileSync(path.join(here, 'bridge.js')) } : { contentType: 'text/html', body: '' }));
await page.goto('http://art/');
for (const { to, ...o } of PICTURES) {
  const url = await page.evaluate(async o => {
    const { draw, drift } = await import('/bridge.js'), c = Object.assign(document.createElement('canvas'), { width: o.w, height: o.h });
    (o.drift ? drift : draw)(c, o); return c.toDataURL('image/webp', o.q);
  }, o);
  const file = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(to, file); console.log(path.basename(to), Math.round(file.length / 1024), 'KB');
}
await browser.close();
