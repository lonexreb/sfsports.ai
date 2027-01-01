import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

// fetch is replaced, so nothing leaves this computer, and the refusal means no file is written.
const FETCH = `data:text/javascript,${encodeURIComponent("globalThis.fetch = async url => { console.log('SENT TO ' + url); return { ok: false, status: 401 }; };")}`;

test('a stray AI_URL never receives the key a person pastes', () => {
  const { stdout, stderr, status } = spawnSync(process.execPath, ['--import', FETCH, path.join(import.meta.dirname, 'ai.mjs')], { input: 'a-made-up-key-123\n', encoding: 'utf8', env: { ...process.env, AI_URL: 'http://stray.example' } });
  assert.match(stdout, /SENT TO /); assert.doesNotMatch(stdout, /stray\.example/);
  assert.equal(status, 1); assert.match(stderr, /nothing changed/);
});
