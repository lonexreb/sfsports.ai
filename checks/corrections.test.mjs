import test from 'node:test';import assert from 'node:assert/strict';
import {load,season,recount,fixEvents,near,IDS,clone,freeze} from './lib.mjs';
const {applyCorrections}=await load('corrections'),{compute}=await load('measures');
const S=season(),G=freeze(S.games.find(g=>g.id===S.tonight));
const C=(eventId,field,to,status='accepted',from=null,id='c'+eventId+field+to+status)=>({id,eventId,field,from,to,by:'coach',status});
const pick=f=>G.events.find(f).id,us=G.us;
const steal=pick(e=>e.type==='turnover'&&e.team===us&&e.steal),three=pick(e=>e.type==='shot'&&e.team===us&&e.kind==='three'&&e.made),ast=pick(e=>e.type==='shot'&&e.team===us&&e.assist),
  oreb=pick(e=>e.type==='rebound'&&e.off&&e.team===G.opp),ft1=pick(e=>e.type==='ft'&&e.team===us&&e.n===1&&e.of===2&&e.made),opp2=pick(e=>e.type==='shot'&&e.team===G.opp&&e.kind==='jumper');
const CASES=[['turnover was not a steal',C(steal,'steal',null)],['turnover removed',C(steal,'deleted',true)],['three was a two',C(three,'kind','jumper')],['no assist',C(ast,'assist',null)],['first free throw missed',C(ft1,'made',false)],['offensive rebound removed',C(oreb,'deleted',true)],['opponent jumper was a layup',C(opp2,'kind','layup')]];
const sig=r=>JSON.stringify([r.num,r.den,r.value,r.parts??null,r.for,r.against]),rs=r=>JSON.stringify([r.num,r.den,r.parts??null,r.for,r.against,r.firstIds??null]),AGAINST=['M03','M04','M06','M07','M08','M09','M10','M14']; // M11 against has its own test below

test('questioned and rejected corrections change nothing',()=>{for(const[,c]of CASES)for(const status of['questioned','rejected']){const g=applyCorrections(G,[{...c,status}]);assert.deepEqual(g.events,G.events);for(const id of IDS)assert.equal(sig(compute(id,g)),sig(compute(id,G)))}});
for(const[name,c]of CASES)test('accepted: '+name+' moves exactly the right measures',()=>{const before=JSON.stringify(G),g=applyCorrections(G,freeze([clone(c)]));assert.equal(JSON.stringify(G),before,'original untouched');assert.notEqual(g,G);
  const w=fixEvents(G,[c]);let moved=0;
  for(const id of IDS)for(const side of['us','opp']){const a=recount(id,G,side),b=recount(id,w,side),r=compute(id,g,side);assert.deepEqual([r.num,r.den],[b.num,b.den],`${id} ${side}`);assert.ok(near(r.value,b.value));if(AGAINST.includes(id))assert.deepEqual([...r.against].sort(),b.against,`${id} ${side} against`);
    if(rs(a)===rs(b))assert.equal(sig(r),sig(compute(id,G,side)),`${id} ${side} must not move`);else moved++}
  assert.ok(moved>0)});
test('steal removed moves M07 only (for us)',()=>{const g=applyCorrections(G,[CASES[0][1]]);const m=IDS.filter(id=>compute(id,g).num!==compute(id,G).num||compute(id,g).den!==compute(id,G).den);assert.deepEqual(m,['M07']);assert.equal(compute('M07',g).num,compute('M07',G).num-1)});
test('the last accepted one wins, per event and field',()=>{const g=applyCorrections(G,[C(three,'kind','jumper'),C(three,'kind','layup'),C(three,'kind','dunk','questioned'),C(three,'assist','32')]);const e=g.events.find(x=>x.id===three);assert.equal(e.kind,'layup');assert.equal(e.assist,'32')});
test('deletion removes the event; a later accepted deleted:false brings it back',()=>{assert.ok(!applyCorrections(G,[C(steal,'deleted',true)]).events.some(e=>e.id===steal));assert.equal(applyCorrections(G,[C(steal,'deleted',true)]).events.length,G.events.length-1);
  assert.ok(applyCorrections(G,[C(steal,'deleted',true),C(steal,'deleted',false,'accepted',true)]).events.some(e=>e.id===steal))});
test('a correction for another game does nothing, and no corrections is fine',()=>{const o=S.games[0].events.find(e=>e.type==='shot').id;assert.deepEqual(applyCorrections(G,[C(o,'deleted',true)]).events,G.events);assert.deepEqual(applyCorrections(G,[]).events,G.events)});
test('an offensive rebound that led to no points: taking it away shortens the M11 list, never the M11 number (1.2)',()=>{const w=recount('M11',G),dry=w.against[0];assert.ok(dry);const r=compute('M11',applyCorrections(G,[C(dry,'deleted',true)]));
  assert.deepEqual([r.num,r.den],[w.num,w.den]);assert.deepEqual([...r.against].sort(),w.against.filter(x=>x!==dry))});
test('taking out any one play of tonight gives the recounted numbers',()=>{const bad=[];for(const e of G.events.filter(e=>['shot','ft','turnover','rebound'].includes(e.type))){const k=[C(e.id,'deleted',true)],g=applyCorrections(G,k),w=fixEvents(G,k);for(const id of['M01','M03','M04','M06','M07','M09','M10','M11','M14','M16','M17'])for(const side of['us','opp']){const r=compute(id,g,side),b=recount(id,w,side);if(r.num!==b.num||r.den!==b.den)bad.push(`${e.id} ${e.type} ${id} ${side}: ${r.num}/${r.den}, recount ${b.num}/${b.den}`)}}assert.deepEqual(bad,[])});
