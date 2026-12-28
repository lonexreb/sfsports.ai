import test from 'node:test';import assert from 'node:assert/strict';
import {load,season,recount,game,wrap,clone,freeze} from './lib.mjs';
const {pickFix,judge}=await load('verdict'),{findClaims}=await load('claims'),{writeVerdict}=await load('words');
const ck=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;
// n possessions each: A turns it over k times, else scores; B scores a two each time, or nothing (turnover) right after our turnover when dry
function tos(id,n,k,dry=false){let t=1200,a=0,b=0;const L=['20:00 start'];for(let i=0;i<n;i++){const lose=i<k;t-=10;L.push(`${ck(t)} A 4 ${lose?'to s2':'jumper+'}`);if(!lose)a+=2;t-=9;const nil=lose&&dry;L.push(`${ck(t)} B 1 ${nil?'to':'jumper+'}`);if(!nil)b+=2}return game(id,[...L,'00:00 end'],[a,b])}
// B misses n times; A gets k of the n rebounds, B the others (then scores)
function rebs(id,n,k){let t=1200,b=0;const L=['20:00 start'];for(let i=0;i<n;i++){t-=20;L.push(`${ck(t)} B 1 jumper-`);t-=1;if(i<k)L.push(`${ck(t)} A 5 def`,`${ck(t-=5)} A 4 to`);else{L.push(`${ck(t)} B 2 off`,`${ck(t-=2)} B 2 layup+`);b+=2}}return game(id,[...L,'00:00 end'],[0,b])}
const F=(measure,num,den,bad,practised='yes')=>({id:'fx',claimId:'c',measure,version:1,side:'us',pickedBy:'coach',pickedAt:'2026-01-01T00:00:00Z',triggerGame:'T',baseline:{value:num/den,num,den,games:['b1','b2','b3','b4','b5']},badDirection:bad,practised,state:'picked'});
const T=tos('T',50,30),run=(f,gs)=>{const s=freeze(wrap([clone(T),...gs]));const v=judge(freeze(clone(f)),s,gs.map(g=>g.id));return{v,s,f}};
const TO=F('M06',90,600,'up'),RB=F('M10',490,700,'down'),TP=F('M08',80,80,'up');
const three=f=>[1,2,3].map(i=>f('n'+i));
// z by hand for turnovers, baseline .15: 3/60 -> -2.1; 18/60 -> +2.9; 9/60 -> 0; 1.28 is the 10% line
const CASES=[['too few chances',TO,[tos('n1',8,0)],'too_few',0,8],['no games',TO,[],'too_few',0,0],
 ['1 game, far fewer',TO,[tos('n1',60,3)],'right_way',3,60],['2 games, far fewer',TO,[tos('n1',60,3),tos('n2',60,3)],'right_way',6,120],['1 game, far more',TO,[tos('n1',60,18)],'wrong_way',18,60],['1 game, same',TO,[tos('n1',60,9)],'too_close',9,60],
 ['3 games, far fewer',TO,three(i=>tos(i,60,3)),'better_than_before',9,180],['3 games, far more',TO,three(i=>tos(i,60,18)),'worse_than_before',54,180],['3 games, same',TO,three(i=>tos(i,60,9)),'too_close',27,180],
 ['rebounds up is better',RB,three(i=>rebs(i,30,27)),'better_than_before',81,90],['rebounds down is worse',RB,three(i=>rebs(i,30,15)),'worse_than_before',45,90],
 ['no points after 36 turnovers (baseline 1.0 each)',TP,three(i=>tos(i,40,12,true)),'better_than_before',0,36],['2 points after every turnover',TP,three(i=>tos(i,40,12)),'worse_than_before',72,36],['5 turnovers is too few for M08',TP,[tos('n1',40,5)],'too_few',10,5]];
for(const[n,f,gs,state,num,den]of CASES)test('verdict: '+n,()=>{const{v}=run(f,gs);assert.equal(v.state,state);assert.deepEqual([v.num,v.den],[num,den]);assert.equal(v.fixId,'fx');assert.equal(v.baselineValue,f.baseline.value);assert.deepEqual(v.games,gs.map(g=>g.id));if(den)assert.ok(Math.abs(v.value-num/den)<1e-9);else assert.equal(v.value,null)});
const CAUSE=/because|thanks to|due to|caused?\b|paid off|as a result|led to|made the difference|practi[sc]\w* (is |has |was )?(work|help)/i,NEG=/\b(not|never|no|cannot|can't|doesn't|don't|isn't)\b/i;
const NOTP=/(\bnot\b|n't|never|\bno\b|unknown|unclear|unsure|nobody).{0,80}practi[sc]|practi[sc]\w*.{0,80}(\bnot\b|n't|unknown|\bno\b|unclear|unsure)/i;
for(const p of['yes','no','unknown'])test(`words of the verdict, practised ${p}`,()=>{for(const[n,f0,gs]of CASES){const{v,s,f}=run({...f0,practised:p},gs);for(const t of[writeVerdict(v,f,s),v.text]){assert.equal(typeof t,'string');assert.ok(t.length>10,n);assert.doesNotMatch(t,/\bfix(ed|es)\b/i,n);assert.doesNotMatch(t,/statistic|p-value|confidence|significan|guarantee|effort|attitude|lazy/i);
  for(const q of t.split(/[.!?]\s*/))if(CAUSE.test(q))assert.match(q,NEG,`${n}: claims practice caused it: ${q}`)}
  if(p!=='yes')assert.match(writeVerdict(v,f,s),NOTP,`${n}: must say it was not (or may not have been) practised`)}});
const S=freeze(season());const pick=s=>{const c=findClaims(s,'g9').fixes.find(c=>c.measure==='M07');return pickFix(c,s,'g9','Coach','2026-12-19T09:00:00Z')};
test('pickFix: baseline pools the earlier games, without the trigger game',()=>{const f=pick(S),g=S.games.slice(0,8),n=g.reduce((a,x)=>a+recount('M07',x).num,0),d=g.reduce((a,x)=>a+recount('M07',x).den,0);
  assert.deepEqual([f.baseline.num,f.baseline.den],[n,d]);assert.ok(Math.abs(f.baseline.value-n/d)<1e-9);assert.deepEqual(f.baseline.games,g.map(x=>x.id));assert.equal(f.triggerGame,'g9');assert.equal(f.measure,'M07');assert.equal(f.badDirection,'up');assert.equal(f.state,'picked');assert.equal(f.practised,'unknown');assert.equal(f.pickedBy,'Coach');assert.equal(f.pickedAt,'2026-12-19T09:00:00Z');assert.ok(f.claimId)});
test('the baseline is frozen: rewriting old games or correcting them later does not move it',()=>{const f=pick(S),a=judge(f,S,['g10']);const s=clone(S);for(const g of s.games.slice(0,9))g.events=g.events.filter(e=>e.type!=='turnover');const b=judge(f,s,['g10']);assert.equal(b.baselineValue,a.baselineValue);assert.equal(b.state,a.state);
  const e=S.games[0].events.find(x=>x.type==='turnover'&&x.steal&&x.team===S.us);assert.equal(judge(f,S,['g10'],[{id:'k',eventId:e.id,field:'deleted',from:null,to:true,by:'c',status:'accepted'}]).baselineValue,a.baselineValue)});
test('the trigger game is left out of the verdict even if it is passed in',()=>{const f=pick(S),a=judge(f,S,['g10']),b=judge(f,S,['g9','g10']);assert.deepEqual([b.num,b.den,b.games,b.state],[a.num,a.den,a.games,a.state])});
test('next game: numbers match the recount',()=>{const v=judge(pick(S),S,['g10']),w=recount('M07',S.games[9]);assert.deepEqual([v.num,v.den],[w.num,w.den])});
