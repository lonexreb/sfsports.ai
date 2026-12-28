import test from 'node:test';import assert from 'node:assert/strict';
import {load,season,secs,cut,clone,freeze} from './lib.mjs';import {FX} from './fixtures.mjs';
const {cutPossessions}=await load('possessions');
for(const f of FX)test('possessions '+f.name,()=>{
  const p=cutPossessions(freeze(clone(f.g)));
  assert.deepEqual(p.map(x=>[x.team==='AAA'?'A':'B',x.points,x.endedBy,x.startClock,x.endClock,x.firstShotSeconds??null,x.offRebounds]),f.poss);
  for(const x of p){assert.equal(x.seconds,secs(x.startClock)-secs(x.endClock));assert.equal(x.gameId,f.g.id)}
  assert.equal(new Set(p.map(x=>x.id)).size,p.length,'possession ids are unique')});
test('every shot, free throw and turnover sits in exactly one possession of its own team',()=>{for(const g of season().games){
  const p=cutPossessions(g),n=new Map();for(const x of p)for(const id of x.events)n.set(id,[...(n.get(id)||[]),x]);
  for(const e of g.events)if(['shot','ft','turnover'].includes(e.type)){assert.equal(n.get(e.id)?.length,1,e.id);assert.equal(n.get(e.id)[0].team,e.team);assert.equal(n.get(e.id)[0].period,e.period)}}});
test('season: possession points equal the final score, and match the recount',()=>{for(const g of season().games){const p=cutPossessions(g);
  for(const t of[g.us,g.opp])assert.equal(p.filter(x=>x.team===t).reduce((s,x)=>s+x.points,0),g.final[t],g.id+t);
  assert.deepEqual(p.map(x=>[x.team,x.points,x.endedBy,x.startClock,x.endClock,x.firstShotSeconds??null,x.offRebounds]),cut(g).map(x=>[x.team,x.pts,x.how,x.start,x.end,x.first,x.orb]))}});
