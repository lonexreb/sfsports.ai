import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FILM, PART, partBytes, partsIn, partsLeft, safePath } from '../src/lib/rules.ts';

test('a sign-in can only return to this site', () => {
  for (const bad of ['//evil.test', '/\\evil.test', 'https://evil.test', 'javascript:alert(1)', '/a\\b', '/ x', '', null, ['/x']]) assert.equal(safePath(bad), '/teams', String(bad));
  assert.equal(safePath('/join/abc?x=1'), '/join/abc?x=1');
});
test('parts add up to the whole film', () => {
  for (const bytes of [1, PART - 1, PART, PART + 1, 5 * PART + 7]) {
    let sum = 0; for (let n = 1; n <= partsIn(bytes); n++) sum += partBytes(n, bytes);
    assert.equal(sum, bytes);
  }
  assert.ok(partsIn(MAX_FILM) <= 10_000, 'storage allows 10,000 parts');
});
test('only missing or wrong-sized parts are sent again', () => {
  const bytes = 3 * PART + 5;
  assert.deepEqual(partsLeft(bytes, []), [1, 2, 3, 4]);
  assert.deepEqual(partsLeft(bytes, [{ n: 1, bytes: PART }, { n: 2, bytes: 9 }, { n: 4, bytes: 5 }]), [2, 3]);
});
