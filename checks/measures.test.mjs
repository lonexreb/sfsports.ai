import test from 'node:test';import assert from 'node:assert/strict';
import {load,season,recount,near,IDS,clone,freeze} from './lib.mjs';import {FX} from './fixtures.mjs';import {check,wantFrom} from './parts.mjs';
const {MEASURES,compute}=await load('measures');
const COUNTS=['M02','M03','M04','M05','M06','M07','M09','M10','M14','M17']; // num is a number of events
const FIX=['M03','M04','M06','M07','M08','M09','M10','M11','M17'];
const UP=['M06','M07','M08','M11','M16','M17'],DOWN=['M01','M03','M04','M09','M10','M14'];
test('the list has all 17 with the right direction and fix flag',()=>{assert.deepEqual(MEASURES.map(m=>m.id).sort(),IDS);
  for(const m of MEASURES){assert.ok(m.name&&m.version&&m.unit!==undefined,m.id);if(UP.includes(m.id))assert.equal(m.badDirection,'up',m.id);if(DOWN.includes(m.id))assert.equal(m.badDirection,'down',m.id);
    if(FIX.includes(m.id))assert.equal(m.canBeFix,true,m.id);if(['M01','M02','M05','M12','M15','M16'].includes(m.id))assert.ok(!m.canBeFix||m.canBeFix==='no',m.id)}});
for(const f of FX)for(const side of['us','opp'])test(`measures ${f.name} (${side})`,()=>{const g=freeze(clone(f.g));
  for(const[id,[num,den]]of Object.entries(f[side])){const r=compute(id,g,side);assert.deepEqual([r.num,r.den],[num,den],id);assert.ok(near(r.value,den?num/den:null),`${id} value ${r.value}`);assert.equal(r.measure,id);assert.equal(r.side,side)}
  if(side==='us')for(const id in f.parts)check(assert,id,compute(id,g,side).parts,f.parts[id],id)
  const z=['M13','M15'].map(id=>compute(id,g,side));for(const r of z)if(r.den===0)assert.equal(r.value,null)});
test('default side is us',()=>{const g=FX[0].g;assert.deepEqual(compute('M07',g),compute('M07',g,'us'))});
for(const id of IDS)test(`season recount ${id}`,()=>{for(const g of season().games)for(const side of['us','opp']){const r=compute(id,g,side),w=recount(id,g,side),at=`${id} ${g.id} ${side}`;
  assert.deepEqual([r.num,r.den],[w.num,w.den],at);assert.ok(near(r.value,w.value),at);
  for(const k of['for','against','unclear'])assert.ok(Array.isArray(r[k]),at+' '+k);
  if(COUNTS.includes(id))assert.equal(r.for.length,r.num,at+' for ids match the count');
  if(w.for)assert.deepEqual([...r.for].sort(),w.for,at+' for');
  if(w.against&&['M03','M04','M06','M07','M08','M09','M10','M11','M14'].includes(id))assert.deepEqual([...r.against].sort(),w.against,at+' against');
  if(w.parts&&(id!=='M15'||side==='us'))check(assert,id,r.parts,wantFrom(id,w.parts),at)}});
// Worked out by hand from the comments in fixtures.mjs: [us, opp] lengths of `against`
const DRY={M08:[[0,0],[1,1],[1,0],[0,0],[1,0]],M11:[[0,0],[1,0],[0,0],[0,0],[0,1]]};
for(const id in DRY)test(`${id} against, by hand: ${id==='M08'?'turnovers that cost no points':'offensive rebounds that led to no points'}`,()=>FX.forEach((f,i)=>['us','opp'].forEach((side,k)=>{const r=compute(id,f.g,side);assert.equal(r.against.length,DRY[id][i][k],f.name+' '+side);
  for(const x of r.against){const e=f.g.events.find(e=>e.id===x);assert.ok(id==='M08'?e.type==='turnover'&&e.team===(side==='us'?'AAA':'BBB'):e.type==='rebound'&&e.off&&e.team===(side==='us'?'BBB':'AAA'))}})));
