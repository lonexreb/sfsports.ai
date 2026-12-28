// Version 1 data still gives exactly what it gave on 28 December 2026, before the version 2 work.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {snapshot} from './pin/snapshot.mjs';
const P=JSON.parse(readFileSync(new URL('./pin/v1.json',import.meta.url),'utf8')),now=JSON.parse(JSON.stringify(await snapshot(P.season)));
for(const k of['claims','words','traces','fixes'])test(`version 1 season: ${k} unchanged for every game`,()=>{P.out.forEach((g,i)=>assert.deepEqual(now[i][k],g[k],g.id))});
test('there is something to compare: claims, a verdict and a pattern or good claim',()=>{assert.ok(P.out.flatMap(g=>g.claims.fixes).length>3);assert.ok(P.out.flatMap(g=>g.fixes).flatMap(f=>f.verdicts).length>3)});
test('version 1 season: possessions unchanged; the only new field is startKnown, always true',()=>{P.out.forEach((g,i)=>{assert.deepEqual(now[i].possessions.map(({startKnown,...p})=>{assert.notEqual(startKnown,false);return p}),g.possessions,g.id)})});
test('version 1 season: all 17 measures unchanged, no estimate mark, nothing blocked',()=>{P.out.forEach((g,i)=>{now[i].measures.flat().forEach(r=>{assert.ok(!r.estimate&&!r.blocked)});const strip=a=>a.map(x=>x.map(({estimate,blocked,...r})=>r));assert.deepEqual(strip(now[i].measures),strip(g.measures),g.id)})});
