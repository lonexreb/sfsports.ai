// What the browser tests share: a phone-sized page, and signing in with the code from the local mailbox.
import { chromium } from 'playwright';

export const SITE = process.env.SITE ?? 'http://127.0.0.1:3000';
const MAIL = 'http://127.0.0.1:54324', SHOTS = process.env.SHOTS;
export const run = Date.now(), ok = m => console.log('ok  ', m);

export const browser = await chromium.launch();
export const open = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); c.setDefaultTimeout(15_000); const p = await c.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); return p; };
export const shot = (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });

export const choose = async (p, label, f) => { await p.locator(`input[aria-label="${label}"]:enabled`).waitFor({ state: 'attached' }); await p.getByLabel(label).setInputFiles(f); };
async function codeFor(email) {
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    if (messages?.[0]) { const m = await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json(); return m.Text.match(/\b\d{6}\b/)[0]; }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('No code arrived');
}
export async function signIn(p, email, from = '/sign-in') {
  await p.goto(SITE + from);
  await p.getByLabel('Email').fill(email); await p.getByRole('button', { name: 'Send me a code' }).click();
  await p.getByLabel('Code').fill('000000'); await p.getByRole('button', { name: 'Sign in' }).click();
  await p.getByText('That code is wrong').waitFor();
  await p.getByLabel('Code').fill(await codeFor(email)); await p.getByRole('button', { name: 'Sign in' }).click();
}
