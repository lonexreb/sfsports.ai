import test from 'node:test';import assert from 'node:assert/strict';
import {load,season,claimPool,clone,claimsOf,recount,cut,pts} from './lib.mjs';
const {findClaims}=await load('claims'),{writeClaim}=await load('words'),{trace}=await load('trace');
export const W=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
// Plain rewordings, true by construction from the claim's own result. U = us, O = tonight's opponent.
export function reword({c,s}){const g=s.games.find(x=>x.id===c.gameIds.at(-1)),U=s.teams[g.us].name,O=s.teams[g.opp].name,{num:n,den:d}=c.result,x=d-n;
  const bad=c.role==='fix'?'worse':'better',T={
  M03:[`${U} took layups on ${n} of ${d} shots inside the arc tonight.`,`Tonight ${U} tried ${n} layups.`],
  M04:[`${U} shot ${n} free throws tonight.`,`${U} had ${n} free throws and ${d} shots.`],
  M06:[`${U} turned it over ${n} times tonight.`,`${U} lost the ball on ${n} of ${d} possessions.`],
  M07:[`${U} had the ball stolen ${n} times tonight.`,`${U} lost the ball to steals on ${n} of ${d} possessions.`],
  M08:[`${O} scored ${n} points right after turnovers by ${U}.`],
  M09:[`${U} got ${n} of ${d} offensive rebound chances.`,`${U} had ${n} offensive rebounds tonight.`],
  M10:[`${U} got ${n} of ${d} defensive rebounds.`,`${O} got ${x} offensive rebounds tonight.`],
  M11:[`${O} scored ${n} second-chance points tonight.`],M17:[`${O} shot ${n} free throws tonight.`],
  M14:[`${U} had an assist on ${n} of ${d} baskets.`]}[c.measure]??[];
  return T.map(t=>({t,n:String(c.measure==='M10'&&t.startsWith(O)?x:n),d:String(d),U,O,dir:bad})).flatMap(r=>[r,{...r,t:r.t+` That is ${bad} than usual.`}])}
const seen=v=>JSON.stringify(v,(k,x)=>['for','against','unclear','id','eventIds','clips'].includes(k)?undefined:typeof x==='number'?Math.round(x*100)/100+' '+Math.round(x)+' '+Math.round(x*100)+' '+Math.round(x*10)/10:x);
const P=claimPool(findClaims,4).filter(p=>p.c.kind==='tonight');
const known=p=>new Set((seen([p.c.facts,p.c.result,p.c.baseline])+' '+Object.values(writeClaim(p.c,p.s)).join(' ')).match(/\d+(\.\d+)?/g));
const free=(p,from)=>{const k=known(p);for(let i=+from+1;;i++)if(!k.has(String(i)))return String(i)};
const sub=(t,a,b)=>t.replace(new RegExp(`(?<![\\d.])${a}(?![\\d.]*\\d)`),b);
const pickN=(a,n)=>{const o=[];for(let i=0;i<Math.min(n,a.length);i++)o.push(a[Math.floor(i*a.length/Math.min(n,a.length))]);return o};
const mine=P.flatMap(p=>reword(p).map(r=>({...r,p})));
const own=P.flatMap(p=>{const w=writeClaim(p.c,p.s);return[w.headline,w.body,w.headline+' '+w.body].map(t=>({t,p}))});
export const clean=[...pickN(own,50),...pickN(mine,50)];
const PLANT={
  'wrong count':()=>mine.map(r=>({...r,t:sub(r.t,r.n,free(r.p,r.n))})),
  'swapped teams':()=>mine.filter(r=>r.t.includes(r.U)||r.t.includes(r.O)).map(r=>({...r,t:r.t.replaceAll(r.U,'@@').replaceAll(r.O,r.U).replaceAll('@@',r.O)})),
  'reversed direction':()=>mine.filter(r=>/worse|better/.test(r.t)).map(r=>({...r,t:r.t.replace(/worse|better/,m=>m==='worse'?'better':'worse')})),
  'stale number':()=>P.flatMap(p=>{ // the claim was right before a correction; the old sentence is checked against the new claim
    const g=p.s.games.at(-1),id=p.c.result.for[0];if(p.c.measure!=='M07'&&p.c.measure!=='M06'&&p.c.measure!=='M17')return[];const e=g.events.find(x=>x.id===id);if(e.type==='ft'&&e.made&&e.n===e.of)return[];
    const n=claimsOf(findClaims(p.s,g.id,[{id:'k',eventId:id,field:'deleted',from:null,to:true,by:'coach',status:'accepted'}])).find(c=>c.measure===p.c.measure);if(!n||n.result.num!==p.c.result.num-1)return[];
    const q={c:n,s:p.s};if(known(q).has(String(p.c.result.num)))return[];return reword(p).map(r=>({...r,p:q}))}),
  'spelled-out number':()=>mine.flatMap(r=>{const k=known(r.p);const w=[...W.keys()].slice(3).find(i=>!k.has(String(i)));return w&&+r.n!==w?[{...r,t:sub(r.t,r.n,W[w])}]:[]}),
  'wrong jersey':()=>mine.flatMap(r=>{const f=JSON.stringify(r.p.c.facts),k=known(r.p);const no=[...r.p.s.teams[r.p.s.us].roster.map(x=>x.no),'44','77'].filter(n=>!f.includes(n)&&!k.has(n));return no.slice(-3).map(n=>({...r,t:r.t+` Watch #${n}.`}))}),
  'wrong n of m':()=>mine.filter(r=>/\d+ of \d+/.test(r.t)).flatMap(r=>[{...r,t:r.t.replace(/(\d+) of (\d+)/,(m,a,b)=>`${b} of ${a}`)},{...r,t:r.t.replace(/(\d+) of (\d+)/,(m,a,b)=>`${a} of ${free(r.p,b)}`)}])};
const quota=[15,14,15,14,14,14,14];
test('200 sentences: block 100 of 100 wrong ones, at most 5 of 100 right ones',()=>{
  assert.ok(P.length>=15,'not enough claims to build sentences: '+P.length);assert.equal(clean.length,100);
  const wrong=clean.map(x=>({x,r:trace(x.t,x.p.c,x.p.s)})).filter(({r})=>!r.ok);
  const miss={};let n=0;Object.entries(PLANT).forEach(([k,f],i)=>{const a=pickN(f(),quota[i]);assert.equal(a.length,quota[i],k+' sentences');n+=a.length;for(const x of a){const r=trace(x.t,x.p.c,x.p.s);if(r.ok)(miss[k]??=[]).push(`${x.p.c.measure} n=${x.p.c.result.num}/${x.p.c.result.den}: ${x.t}`);else assert.ok(r.problems.length>0,'says what is wrong')}});assert.equal(n,100);
  assert.deepEqual(miss,{},'planted errors that got through');assert.ok(wrong.length<=5,`${wrong.length} good sentences blocked:\n`+wrong.slice(0,12).map(({x,r})=>`${x.p.c.measure}: ${x.t} -> ${r.problems.join('; ')}`).join('\n'))});
test('every sentence our own writer makes passes',()=>{for(const p of P){const w=writeClaim(p.c,p.s);for(const t of[w.headline,w.body,w.source]){const r=trace(t,p.c,p.s);assert.ok(r.ok,`${p.c.measure}: ${t} -> ${r.problems}`)}}});
test('a sentence with no numbers or names is fine',()=>{const p=P[0];assert.equal(trace('Look after the ball.',p.c,p.s).ok,true)});
// ---------- all ten games ----------
const S=season(),TEN=S.games.flatMap(g=>claimsOf(findClaims(S,g.id)).map(c=>({c,g,w:writeClaim(c,S)})));
const parts=w=>[w.headline,...w.body.split(/(?<=[.!?])\s+/)].filter(Boolean);
test('ten games: every sentence the writer makes passes for its own claim',()=>{assert.equal(S.games.length,10);const bad=[];for(const{c,w,g}of TEN)for(const t of[...parts(w),w.body,w.source,w.headline+' '+w.body]){const r=trace(t,c,S);if(!r.ok)bad.push(`${g.id} ${c.measure}: ${t} -> ${r.problems.join('; ')}`)}assert.deepEqual([...new Set(bad)],[])});
// Everything countable about a game, by our own recount. Generous on purpose: a sentence counts as true for another game if each of its numbers equals SOME
// quantity it could stand for there, so whatever this test reports really is wrong there.
const NUM=t=>[...t.matchAll(/(?<!#)\b\d+(?:\.\d+)?\b|\b[a-z]+\b/gi)].map(m=>/^\d/.test(m[0])?+m[0]:W.indexOf(m[0].toLowerCase())).filter(n=>n>1); // "one" is left out: "one-off", "this one"
const facts=new Map();function quantities(g){if(facts.has(g))return facts.get(g);const q={},i=S.games.indexOf(g),E=g.events;for(let k=1;k<=17;k++){const id='M'+String(k).padStart(2,'0');for(const side of['us','opp']){const r=recount(id,g,side),v=S.games.slice(0,i).map(x=>recount(id,x,side)).filter(r=>r.value!==null),m=f=>v.reduce((a,r)=>a+f(r),0)/v.length;
    Object.assign(q,{[id+side+'num']:r.num,[id+side+'den']:r.den,[id+side+'rest']:r.den-r.num});if(v.length)Object.assign(q,{[id+side+'exp']:Math.round(m(r=>r.value)*r.den),[id+side+'expRest']:Math.round((1-m(r=>r.value))*r.den),[id+side+'game']:Math.round(m(r=>r.num))})}}
  for(const t of[g.us,g.opp]){const s=t===g.us?'us':'opp';q['pts'+s]=g.final[t];q['line'+s]=E.filter(e=>e.type==='ft'&&e.team===t&&e.made).length;q['fouls'+s]=E.filter(e=>e.type==='foul'&&e.team===t).length}
  const P=cut(g);q.offSteals=P.reduce((a,p,i)=>a+(p.team===g.us&&p.how==='turnover'&&p.ev.at(-1).steal!=null&&P[i+1]?.team===g.opp&&P[i+1].period===p.period?P[i+1].pts:0),0);facts.set(g,q);return q}
const trueIn=(t,from,to)=>{const a=quantities(from),b=quantities(to);if(from.opp!==to.opp&&t.includes(S.teams[from.opp].name))return false;return NUM(t).every(n=>{const k=Object.keys(a).filter(k=>a[k]===n);return!k.length||k.some(k=>b[k]===n)})};
test('ten games: no sentence of one claim passes for another game unless its numbers really match there',()=>{let tried=0,same=0;const bad=[];for(const x of TEN)for(const t of[...parts(x.w),x.w.body])if(NUM(t).length||t.includes(S.teams[x.g.opp].name))for(const y of TEN)if(y.g!==x.g){tried++;if(!trace(t,y.c,S).ok)continue;if(trueIn(t,x.g,y.g))same++;else bad.push(`${x.g.id} ${x.c.measure} passes for ${y.g.id} ${y.c.measure}: ${t}`)}
  assert.ok(tried>100,'tried '+tried);console.log(`cross-game: ${tried} tried, ${same} passed because the numbers match, ${bad.length} wrongly passed`);assert.deepEqual(bad,[])});
