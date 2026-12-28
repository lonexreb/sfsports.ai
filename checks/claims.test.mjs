import test from 'node:test';import assert from 'node:assert/strict';
import {load,season,recount,near,clone,freeze,listLen,claimsOf,luckSeason,patternSeason,BIAS,noUnclear} from './lib.mjs';
const {findClaims}=await load('claims');const {MEASURES}=await load('measures');
const NEVER=['M01','M02','M05','M12','M15','M16'],PAIRS=[['M06','M07','M08'],['M10','M11']],UP=['M06','M07','M08','M11','M17'];
const S=freeze(season());const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
// strength by our own recount (sample sd, 10% floor), null when the measure is not allowed to be a tonight fix
function strong(s,g,prior,m,any){const w=recount(m,g),v=prior.map(x=>recount(m,x).value).filter(x=>x!==null);if(v.length<5||w.value===null)return null;const a=mean(v),sd=Math.max(Math.sqrt(v.reduce((q,x)=>q+(x-a)**2,0)/(v.length-1)),.1*a),z=(w.value-a)/sd*(UP.includes(m)?1:-1);
  const ok=m==='M08'?w.num>=6&&w.den>=8:m==='M11'?w.num>=6&&recount('M09',g,'opp').num>=5:m==='M10'?w.against.length>=8:w.num>=8;return any||(ok&&z>=1.28)?{z}:null}
export function shape(s,gid,r){const i=s.games.findIndex(g=>g.id===gid),g=s.games[i],prior=s.games.slice(0,i);
  assert.ok(Array.isArray(r.fixes)&&Array.isArray(r.blocked)&&'good'in r);assert.ok(r.fixes.length<=3);
  const ms=r.fixes.map(c=>c.measure);for(const m of ms)assert.ok(!NEVER.includes(m)&&m!=='M14',m+' can never be a fix');assert.equal(new Set(ms).size,ms.length);
  for(const p of PAIRS)assert.ok(p.filter(m=>ms.includes(m)).length<=1,'at most one of '+p+' among the fixes, got '+ms);
  for(const p of PAIRS){const k=r.fixes.find(c=>c.kind==='tonight'&&p.includes(c.measure));if(k)for(const m of p){const o=strong(s,g,prior,m);if(o)assert.ok(o.z<=strong(s,g,prior,k.measure,true).z+1e-9,`${m} is stronger than ${k.measure}, so it should be the one kept`)}}
  if(r.good)for(const p of PAIRS)assert.ok(!(p.includes(r.good.measure)&&p.some(m=>ms.includes(m))),'good overlaps a fix');
  r.fixes.forEach((c,k)=>{if(k){const a=r.fixes[k-1];assert.ok(a.strength>c.strength||(a.strength===c.strength&&a.id<c.id),'strongest first, ties by id')}});
  for(const c of claimsOf(r)){for(const k of['id','kind','measure','version','side','result','facts','strength'])assert.ok(c[k]!==undefined,k);assert.ok(['tonight','pattern'].includes(c.kind));assert.equal(c.role,c===r.good?'good':'fix');
    assert.ok(c.gameIds.every(id=>s.games.findIndex(x=>x.id===id)<=i),'no later game');
    if(c.kind==='tonight'){assert.deepEqual(c.gameIds,[gid]);const w=recount(c.measure,g,c.side);assert.deepEqual([c.result.num,c.result.den],[w.num,w.den]);
      if(c.baseline)assert.ok(['clear','maybe'].includes(c.standsOut),c.measure+' standsOut');if(c.measure==='M04')assert.ok(w.den>=20);if(c.baseline){const v=prior.map(x=>recount(c.measure,x,c.side).value).filter(x=>x!==null),m=mean(v);assert.ok(Math.abs(c.baseline.value-m)<1e-9,`${c.measure} baseline`);assert.equal(listLen(c.baseline.games),v.length);
        // sample or population sd both accepted, with the 10% floor
        const ss=v.reduce((a,x)=>a+(x-m)**2,0),ok=[ss/(v.length-1),ss/v.length].map(x=>Math.max(Math.sqrt(x),.1*m)).filter(sd=>Math.abs(sd-c.baseline.sd)<1e-9);assert.ok(ok.length,`${c.measure} sd`);
        const zz=(w.value-m)/c.baseline.sd*(UP.includes(c.measure)||c.measure==='M16'?1:-1);
        if(c.role==='fix'){assert.ok(zz>=1.28-1e-9,`${c.measure} is not far enough from usual`);assert.ok(v.length>=5);
          if(c.measure==='M08')assert.ok(w.num>=6&&w.den>=8);if(c.measure==='M11'){assert.ok(w.num>=6);assert.ok(recount('M09',g,c.side==='us'?'opp':'us').num>=5)}}
        else assert.ok(zz<=-1+1e-9,'good must be at least 1 sd better')}
      else assert.ok(c.role==='good'&&c.measure==='M14'&&w.num/w.den>=.5,'only the assist fallback may have no baseline')}
    else assert.ok(c.gameIds.length>=3&&c.gameIds.includes(gid),'pattern: 3+ games including tonight')}}
test('tonight: steals, then their offensive rebounds; everything well formed',()=>{const r=findClaims(S,'g9');shape(S,'g9',r);const t=r.fixes.filter(c=>c.kind==='tonight').map(c=>c.measure);assert.equal(t[0],'M07');assert.equal(t[1],'M10');assert.ok(r.good)});
test('well formed for every game of the season and for planted effects',()=>{for(const g of S.games)shape(S,g.id,findClaims(S,g.id));for(const k in BIAS)for(let i=0;i<4;i++){const s=luckSeason(300+i,9,{tonight:BIAS[k]});shape(s,s.tonight,findClaims(s,s.tonight))}});
test('a strong planted effect is found',()=>{for(const[k,ok]of Object.entries({M07:['M07','M06'],M10:['M10','M11'],M17:['M17'],M03:['M03']})){let hit=0;for(let i=0;i<10;i++){const s=luckSeason(700+i,9,{tonight:BIAS[k]});if(findClaims(s,s.tonight).fixes.some(c=>ok.includes(c.measure)))hit++}assert.ok(hit>=7,`${k} found ${hit}/10`)}});
test('later games never matter',()=>{for(const gid of['g9','g6']){const base=JSON.stringify(findClaims(S,gid)),i=S.games.findIndex(g=>g.id===gid);const cut=clone(S);cut.games=cut.games.slice(0,i+1);assert.equal(JSON.stringify(findClaims(cut,gid)),base,'removed');
  const m=clone(S);for(const g of m.games.slice(i+1)){g.events=g.events.filter(e=>e.type!=='shot'||!e.made);g.events.forEach(e=>{if(e.type==='turnover')e.steal='4';if(e.type==='rebound')e.off=!e.off});g.final={[g.us]:0,[g.opp]:200}}assert.equal(JSON.stringify(findClaims(m,gid)),base,'mutated')}});
test('an earlier game does matter to the baseline',()=>{const m=clone(S);m.games[0].events.forEach(e=>{if(e.type==='turnover'&&e.team===m.us)e.steal='4'});const f=r=>r.fixes.find(c=>c.measure==='M07').baseline.value;assert.ok(f(findClaims(m,'g9'))>f(findClaims(S,'g9')))});
test('thin history: four earlier games or fewer give no comparison',()=>{for(let n=0;n<=4;n++){const r=findClaims(S,S.games[n].id);assert.equal(r.fixes.filter(c=>c.kind==='tonight').length,0,n+' earlier');if(r.good)assert.ok(r.good.measure==='M14'&&!r.good.baseline);if(n<2)assert.equal(r.fixes.length,0);assert.ok(r.blocked.length>0,'says what was blocked');for(const b of r.blocked)assert.ok(b.measure&&b.reason)}
  const r=findClaims(S,'g6');assert.ok(r.fixes.some(c=>['M06','M07'].includes(c.measure)&&listLen(c.baseline.games)===5),'five earlier is enough')});
test('pure and deterministic; season is not touched',()=>{const s=clone(S),b=JSON.stringify(s);const a=JSON.stringify(findClaims(s,'g9'));assert.equal(JSON.stringify(s),b);for(let i=0;i<3;i++)assert.equal(JSON.stringify(findClaims(clone(S),'g9')),a)});
test('corrections: questioned ones change nothing, accepted ones flow into tonight',()=>{const g=S.games.find(x=>x.id==='g9'),st=g.events.filter(e=>e.type==='turnover'&&e.team===g.us&&e.steal);const c=(e,status)=>({id:'k'+e.id,eventId:e.id,field:'steal',from:e.steal,to:null,by:'coach',status});
  const q=findClaims(S,'g9',[c(st[0],'questioned')]),q0=findClaims(S,'g9');assert.deepEqual(noUnclear(q),noUnclear(q0),'only unclear may change');
  claimsOf(q).forEach((x,i)=>{const was=claimsOf(q0)[i].result,r=x.result,id=st[0].id;assert.ok(was.unclear.every(u=>r.unclear.includes(u)));assert.ok(r.unclear.every(u=>u===id||was.unclear.includes(u)),'only the questioned play is added');if(r.for.includes(id)||r.against.includes(id))assert.ok(r.unclear.includes(id),x.measure+' must list the questioned play as unclear')});assert.ok(q.fixes.find(x=>x.measure==='M07').result.unclear.includes(st[0].id));
  const f=r=>r.fixes.find(x=>x.measure==='M07');assert.equal(f(findClaims(S,'g9',[c(st[0],'accepted')])).result.num,st.length-1);
  assert.ok(!f(findClaims(S,'g9',st.slice(0,10).map(e=>c(e,'accepted')))),'claim goes away when most steals are taken back')});
test('a real quick-shot problem is reported as a pattern, with parts from the pooled games',()=>{const s=patternSeason(),r=findClaims(s,s.tonight);shape(s,s.tonight,r);const c=r.fixes.find(x=>x.measure==='M13');assert.ok(c,'M13 found');assert.equal(c.kind,'pattern')});
test('blocked list never names a measure that was also reported as a fix',()=>{const r=findClaims(S,'g9');for(const c of r.fixes)assert.ok(!r.blocked.some(b=>b.measure===c.measure),c.measure);assert.ok(MEASURES.length===17)});
test('assist fallback: no comparison, so its baseline is null (1.2)',()=>{let thin=0,thick=0;const look=(s,g)=>{const c=findClaims(s,g.id).good;if(c?.measure!=='M14')return;const i=s.games.indexOf(g),prior=s.games.slice(0,i),z=strong(s,g,prior,'M14',true)?.z??0;
    if(i<5||z>-1+1e-9){assert.equal(c.baseline,null,`${g.id}: assists are not 1 sd better, so this is the fallback`);assert.ok(c.result.num/c.result.den>=.5);i<5?thin++:thick++}};
  for(const g of S.games)look(S,g);for(let i=0;i<150;i++){const s=luckSeason(4000+i,9);look(s,s.games.at(-1))}assert.ok(thin>0&&thick>0,`fallbacks seen: thin ${thin}, thick ${thick}`)});
test('turnover story: seasons with both steals and points after turnovers planted still give one fix from the group',()=>{let both=0;for(let i=0;i<12;i++){const s=luckSeason(8800+i,9,{tonight:(a,b)=>a==='us'?(b.steal?1:.3):b.pts?1:.35});const g=s.games.at(-1),p=s.games.slice(0,-1);if(strong(s,g,p,'M07')&&strong(s,g,p,'M08'))both++;shape(s,s.tonight,findClaims(s,s.tonight))}assert.ok(both>=3,'planted overlap '+both)});
