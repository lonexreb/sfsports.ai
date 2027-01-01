// npm run ai: connects the AI. It asks for your OpenRouter key and a monthly limit, checks the key, and keeps both in one file on this computer.
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';

const FILE = path.join(import.meta.dirname, '../apps/web/.env.ai.local');
const had = existsSync(FILE) ? Object.fromEntries(readFileSync(FILE, 'utf8').trim().split('\n').filter(Boolean).map(l => l.split(/=(.*)/).slice(0, 2))) : {};
const API = had.AI_URL || 'https://openrouter.ai/api/v1'; // never an address from the environment: the key a person pastes is sent there
// Written beside the old file and then swapped in, readable by you alone.
function save(settings) {
  const next = `${FILE}.new`;
  writeFileSync(next, Object.entries(settings).filter(([, v]) => v).map(([k, v]) => `${k}=${v}\n`).join(''), { mode: 0o600 });
  chmodSync(next, 0o600); renameSync(next, FILE);
}
if (process.argv[2] === 'off') {
  save({ ...had, OPENROUTER_API_KEY: '' });
  console.log('\nThe AI is off, and the key is no longer on this computer. Restart the app: Ctrl-C in its window, then npm start.\nTo cancel the key itself, go to https://openrouter.ai/settings/keys');
  process.exit(0);
}

const lines = createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY }), typed = lines[Symbol.asyncIterator]();
let hidden = false;
const show = lines._writeToOutput?.bind(lines);
if (show) lines._writeToOutput = s => { if (!hidden) show(s); else if (/[\r\n]/.test(s)) show('\n'); }; // the key never shows on the screen
async function ask(question, secret = false) {
  process.stdout.write(question); hidden = secret;
  const { value = '' } = await typed.next();
  hidden = false; return value.trim();
}
const fail = m => { console.error(`\n${m}`); process.exit(1); };

console.log('\nThis connects the AI. You need a key from https://openrouter.ai/settings/keys\nWhen you make the key there, give it a credit limit that resets every month. That is the firmest stop, because OpenRouter enforces it.\n');
const key = await ask(`Paste your OpenRouter key and press Return. It will not show.${had.OPENROUTER_API_KEY ? ' Just Return keeps the one you have.' : ''} `, true) || had.OPENROUTER_API_KEY;
if (!key) fail('No key was given, so nothing changed.');
if (!/^[\x21-\x7e]{10,300}$/.test(key)) fail('That does not look like a key, so nothing changed.');
let res;
try { res = await fetch(`${API}/key`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) }); } catch { fail('OpenRouter could not be reached, so nothing changed. Check your internet connection.'); }
if (!res.ok) fail(res.status === 401 ? 'OpenRouter does not know this key, so nothing changed.' : `OpenRouter answered ${res.status}, so nothing changed. Try again in a minute.`);
const { data = {} } = await res.json(), before = had.AI_MONTHLY_LIMIT || '20';
const limit = (await ask(`The most this app may spend a month, in dollars [${before}]: `)).replace('$', '') || before;
if (!/^\d{1,4}(\.\d{1,2})?$/.test(limit)) fail('That is not an amount in dollars, so nothing changed.');
lines.close();
save({ ...had, OPENROUTER_API_KEY: key, AI_MONTHLY_LIMIT: limit });
console.log(`\nThe key works. The app stops asking the AI at $${limit} a month.`);
console.log(data.limit == null ? 'Your key has no limit of its own at OpenRouter. We advise setting one there too.' : `The key's own limit at OpenRouter: $${data.limit} (${data.limit_reset ?? 'in all, it does not reset'}).`);
console.log('Restart the app to use it: Ctrl-C in its window, then npm start. To turn it off: npm run ai off');
