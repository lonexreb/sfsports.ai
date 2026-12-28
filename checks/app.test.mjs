// The app (page/dist/app.html): teams, season, reports, picks followed game by game. SF_APPFILE may name another file.
// Every expected figure comes from the checker's own recount in lib.mjs. The engine is used only to know how many fixes a game has.
import{describe,test,before,after}from'node:test';import assert from'node:assert/strict';
import{createRequire}from'node:module';import{readFileSync,existsSync}from'node:fs';import path from'node:path';import{pathToFileURL}from'node:url';
import{REPO,load,recount,fixEvents,pts}from'./lib.mjs';import{story}from'./storyref.mjs';
const{chromium}=createRequire(import.meta.url)('playwright');
const FILE=path.resolve(process.env.SF_APPFILE||path.join(REPO,'page/dist/app.html')),URL0=pathToFileURL(FILE).href;
const L=JSON.parse(readFileSync(path.join(REPO,'games/league.json'),'utf8')),{findClaims}=await load('claims');
const T=id=>L.find(t=>t.id===id),IDS=L.map(t=>t.id),nm=(t,c)=>t.teams[c].name;
const M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],day=d=>`${M[+d.slice(5,7)-1]} ${+d.slice(8)}`;
const won=(t,g)=>g.final[t.us]>g.final[g.opp],flat=s=>s.replace(/\s+/g,' ').trim(),one=(n,w,m=w+'s')=>`${n} ${n===1?w:m}`;
const fixesOf=(t,i,corr=[])=>findClaims({...t,games:t.games.slice(0,i+1)},t.games[i].id,corr).fixes;
let br;before(async()=>{assert.ok(existsSync(FILE),'no app at '+FILE);br=await chromium.launch()});after(()=>br?.close());

async function open(hash='#/',{init,ctxOpts}={}){
  const ctx=await br.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,reducedMotion:'reduce',...ctxOpts}),p=await ctx.newPage(),bad=[];p.setDefaultTimeout(4000);
  p.on('pageerror',e=>bad.push('error '+e.message));p.on('console',m=>m.type()==='error'&&bad.push('console '+m.text()));
  p.on('request',r=>{const u=r.url();if(!/^(data|blob|about):/.test(u)&&u.split(/[?#]/)[0]!==URL0)bad.push('request '+u)});
  if(init)await p.addInitScript(init);await p.goto(URL0+hash);await p.waitForSelector('#main h1');
  return{p,bad,done:async()=>{assert.deepEqual(bad,[],'no errors, nothing fetched');await ctx.close()}}}
// typing an address
const type=async(p,h)=>{await p.evaluate(h=>new Promise(r=>{if(location.hash===h)return r();addEventListener('hashchange',()=>setTimeout(r,0),{once:true});location.hash=h}),h)};
const text=(p,s='#main')=>p.$eval(s,e=>e.innerText.replace(/\s+/g,' ').trim());
const store=(p,id)=>p.evaluate(id=>window.sf.store(id),id);
const acc=s=>s.corrections.filter(c=>c.status==='accepted');
const press=(p,s)=>p.locator(s).first().click();
const nextGame=async p=>{await p.evaluate(()=>{document.querySelector('#s-top h1').dataset.old=1});await press(p,'#bar [data-do="next"]');await p.waitForSelector('#s-top h1:not([data-old])')};
const playerNow=p=>p.$eval('#player',e=>e.open?{count:+e.dataset.count,index:+e.dataset.index,ev:e.dataset.eventId}:null);
const closeP=async p=>{await press(p,'#player [data-act="close"]');await p.waitForFunction(()=>!document.querySelector('#player').open&&!history.state?.sfPlayer)};

// ---- what the followed fix should say ----
const PER100=new Set(['M04','M06','M07','M11','M17']);
const say=(m,v)=>m==='M08'?v.toFixed(2):PER100.has(m)?String(Math.round(v*100)):Math.round(v*100)+'%';
const tot=(m,side,games)=>games.reduce((a,g)=>{const r=recount(m,g,side);return{num:a.num+r.num,den:a.den+r.den}},{num:0,den:0});
const at=(t,id)=>t.games.findIndex(g=>g.id===id);
function want(t,f,upto,corr=[],baseCorr=[]){ // upto: index of the last game counted
  const k=at(t,f.triggerGame),g=t.games.slice(k+1,upto+1).map(g=>fixEvents(g,corr)),b=tot(f.measure,f.side,t.games.slice(0,k).map(g=>fixEvents(g,baseCorr))),n=tot(f.measure,f.side,g);
  return{n,b,games:g,usual:b.num/b.den*n.den,v:n.num/n.den,bv:b.num/b.den}}
const SHARE=['M03','M06','M07','M09','M10'],DOWN=['M03','M04','M09','M10'];
function checkVerdict(s,m,w,where){s=flat(s);const x=s.match(/(\d+) [^.\d]*? on (\d+) [^.\d]*? in (\d+) games?\./);assert.ok(x,`${where}: no counts in "${s}"`);
  assert.deepEqual(x.slice(1).map(Number),[w.n.num,w.n.den,w.games.length],`${where}: "${s}"`);
  const u=s.match(/usually meant about ([\d.]+)\./);assert.ok(u,where+' has a usual figure');assert.ok(Math.abs(+u[1]-w.usual)<=(u[1].includes('.')?.0501:.501),`${where}: usual ${w.usual}, page "${s}"`);
  const gain=(DOWN.includes(m)?1:-1)*(w.v-w.bv);let lead;
  if(SHARE.includes(m)&&w.n.den>=10){const q=(w.n.num+w.b.num)/(w.n.den+w.b.den),z=gain/Math.sqrt(q*(1-q)*(1/w.n.den+1/w.b.den)),many=w.games.length>=3;
    lead=z>=1.2816?(many?'Better than before.':'Going the right way so far.'):z<=-1.2816?(many?'Worse than before.':'Going the wrong way so far.'):'Too close to call.';assert.equal(s.match(/Better than before\.|Going the \w+ way so far\.|Worse than before\.|Too close to call\.|Too few chances to say\./)?.[0],lead,`${where}: expected "${lead}", page "${s}"`)}
  else if(/Better than|Going the right/.test(s))assert.ok(gain>0,where);else if(/Worse than|Going the wrong/.test(s))assert.ok(gain<0,where)}
const readFix=p=>p.evaluate(()=>({verdict:document.querySelector('#s-fixpage [data-verdict]')?.innerText,bars:[...document.querySelectorAll('#s-fixpage .bar b')].map(b=>b.innerText),line:document.querySelector('#s-fixpage h2+p')?.innerText,
  rows:[...document.querySelectorAll('#s-fixpage li[data-game]')].map(l=>({id:l.dataset.game,val:l.querySelector('strong').innerText,see:l.querySelector('[data-open]')?.innerText??'',text:l.innerText}))}));
const mainList=(m,r)=>(['M03','M09','M10'].includes(m)?[r.against,r.for]:[r.for,r.against]).find(a=>a?.length)??[];
async function checkFixPage(p,t,f,upto,corr=[]){const w=want(t,f,upto,corr),x=await readFix(p),where=`${t.id} ${f.id} after ${t.games[upto].id}`;
  checkVerdict(x.verdict,f.measure,w,where+' fix page');assert.deepEqual(x.rows.map(r=>r.id),w.games.map(g=>g.id),where);
  assert.deepEqual(x.bars,(SHARE.includes(f.measure)&&!PER100.has(f.measure))?[say(f.measure,w.v),say(f.measure,w.bv)]:[String(w.n.num),String(Math.round(w.usual))],where+' bars');
  assert.ok(x.line.includes(`marks ${say(f.measure,w.bv)},`),`${where} line: ${x.line}`);
  for(const[i,g]of w.games.entries()){const r=recount(f.measure,g,f.side),n=mainList(f.measure,r).length,row=x.rows[i];assert.equal(row.val,say(f.measure,r.value),`${where} ${g.id}`);
    assert.equal(+(row.see.match(/\d+/)?.[0]??(row.see?1:0)),n,`${where} ${g.id} plays`);assert.ok(flat(row.text).includes(`${day(g.date)}. ${won(t,g)?'Won':'Lost'} ${g.final[t.us]}-${g.final[g.opp]}`),row.text)}
  return x}
const pick=async(p,id)=>{await press(p,`[data-do="pick"][data-id="${id}"]`)};
const accept=(p,ev)=>press(p,`[data-review] [data-event-id="${ev}"] [data-act="accept"]`);
const markWrong=async p=>{const{ev}=await playerNow(p);await press(p,'#player [data-act="wrong"]');await closeP(p);return ev};

describe('app',{concurrency:6},()=>{

// ---------- 1 ----------
test('team list and season screens match the season files, on the first day and with all games',async()=>{const{p,done}=await open();
  const list=()=>p.$$eval('[data-team]',a=>a.map(e=>[e.dataset.team,e.innerText.replace(/\s+/g,' ')]));
  const checkList=async today=>{const rows=await list();assert.deepEqual(rows.map(r=>r[0]),IDS);for(const[id,s]of rows){const t=T(id),g=t.games.slice(0,today(t)),w=g.filter(x=>won(t,x)).length;
    assert.ok(s.includes(nm(t,t.us))&&s.includes(t.squad)&&s.includes(`${w} won, ${g.length-w} lost`)&&s.includes('Last played '+day(g.at(-1).date)),`${id}: ${s}`)}};
  await checkList(t=>t.today);
  for(const all of[false,true])for(const t of L){await press(p,`[data-team="${t.id}"]`);await p.waitForSelector('[data-day]');if(all)await press(p,'[data-day="all"]');
    const G=t.games.slice(0,all?t.games.length:t.today),w=G.filter(x=>won(t,x)).length,s=await text(p);assert.ok(s.includes(`${w} won, ${G.length-w} lost`),s.slice(0,200));
    const rows=await p.$$eval('[data-game]',a=>a.map(e=>[e.dataset.game,e.innerText.replace(/\s+/g,' ').trim(),e.getAttribute('href')]));assert.deepEqual(rows.map(r=>r[0]),G.map(g=>g.id).reverse(),'newest first');
    for(const[id,s,href]of rows){const i=at(t,id),g=G[i],n=i<5?null:fixesOf(t,i).length;assert.equal(href,`#/${t.id}/game/${id}`);
      assert.equal(s,`${g.home===t.us?'':'at '}${nm(t,g.opp)} ${day(g.date)}. ${n===null?'Score only':n?one(n,'fix','fixes'):'No fixes'} ${won(t,g)?'W':'L'} ${g.final[t.us]}-${g.final[g.opp]}`,t.id)}
    const last=G.at(-1),card=await text(p,'.latest');for(const x of[day(last.date),won(t,last)?'Beat':'Lost to',nm(t,last.opp),`${last.final[t.us]}-${last.final[last.opp]}`])assert.ok(card.includes(x),card);
    await press(p,'#crumb a');await p.waitForSelector('[data-team]')}
  await checkList(t=>t.games.length);await done()});

// ---------- 2 ----------
for(const id of IDS)test(`no screen shows a game after today: ${id}`,async()=>{const t=T(id),{p,done}=await open('#/'+id);
  const leak=async(today,where)=>{const later=t.games.slice(today),seenG=t.games.slice(0,today),d=await p.evaluate(()=>{const c=document.body.cloneNode(true);c.querySelectorAll('script,style').forEach(x=>x.remove());
      return{text:document.body.innerText.replace(/\s+/g,' ')+' '+c.textContent.replace(/\s+/g,' '),attrs:[...c.querySelectorAll('*')].flatMap(e=>[...e.attributes].map(a=>a.value)).join(' | '),state:JSON.stringify(window.sf.state()??null),title:document.title}});
    const old=new Set(seenG.map(g=>`${g.final[t.us]}-${g.final[g.opp]}`)),ev=new Set(later.flatMap(g=>g.events.map(e=>e.id)));
    for(const g of later){for(const x of[new RegExp(day(g.date).replace(' ','(?:[a-z]*) ')+'(?!\\d)'),old.has(`${g.final[t.us]}-${g.final[g.opp]}`)?null:new RegExp(`\\b${g.final[t.us]}-${g.final[g.opp]}\\b`)])if(x)assert.doesNotMatch(d.text+d.title,x,`${where} shows ${g.id}`);
      assert.doesNotMatch(d.attrs+d.state,new RegExp(`(^|[^\\w])${g.id}(?!\\d)`),`${where} points at ${g.id}`)}
    for(const e of(d.attrs+d.state).match(/e\d{5}/g)??[])assert.ok(!ev.has(e),`${where} holds play ${e} of a later game`)};
  const sweep=async today=>{await type(p,'#/');await leak(today,'team list');await type(p,'#/'+id);await leak(today,'season');const home=await text(p);
    for(const g of t.games.slice(0,today)){await type(p,`#/${id}/game/${g.id}`);assert.ok((await text(p,'#s-top h1')).includes(String(g.final[t.us])));await leak(today,'report '+g.id)}
    for(const f of(await store(p,id)).picks){await type(p,`#/${id}/fix/${f.id}`);await leak(today,'fix page')}
    for(const g of t.games.slice(today)){await type(p,`#/${id}/game/${g.id}`);await leak(today,`typed address of ${g.id}`);assert.equal(await text(p),home,'a later address shows the season screen');assert.equal((await store(p,id)).today,today,'typing does not move the day')}};
  for(const f of fixesOf(t,t.today-1)){await type(p,`#/${id}/game/${t.games[t.today-1].id}`);await pick(p,f.id)}
  await sweep(t.today);await type(p,'#/'+id);await press(p,'[data-day="next"]');await sweep(t.today+1);
  await type(p,'#/'+id);await press(p,'[data-day="all"]');await type(p,`#/${id}/game/${t.games.at(-1).id}`);await type(p,'#/'+id);await press(p,'[data-day="reset"]');await sweep(t.today);await done()});

// ---------- 3 ----------
// presses every button that opens plays, one after the other, and reads what the player holds
const pressAll=p=>p.evaluate(async()=>{const out=[],dlg=document.querySelector('#player'),keys=[...document.querySelectorAll('#main [data-open]')];
  for(const b of keys){const o={cls:b.className,text:b.innerText.replace(/\s+/g,' ').trim()||b.textContent.replace(/\s+/g,' ').trim(),aria:b.getAttribute('aria-label')??'',side:b.dataset.side,key:b.dataset.open,at:+(b.dataset.at||0),num:b.querySelector('b')?.textContent,label:b.querySelector('span')?.textContent,score:b.dataset.score,claim:b.dataset.claimId};
    b.click();if(!dlg.open){out.push({...o,count:0});continue}const next=dlg.querySelector('[data-act="next"]'),prev=dlg.querySelector('[data-act="prev"]');Object.assign(o,{count:+dlg.dataset.count,index:+dlg.dataset.index,groups:[...dlg.querySelectorAll('.p-groups button')].filter(x=>!x.hidden).map(x=>+x.querySelector('b').textContent),pressed:+dlg.querySelector('.p-groups [aria-pressed="true"] b').textContent});
    while(!prev.disabled)prev.click();o.ids=[dlg.dataset.eventId];while(!next.disabled){next.click();o.ids.push(dlg.dataset.eventId)}
    const back=new Promise(r=>addEventListener('popstate',r,{once:true}));dlg.querySelector('[data-act="close"]').click();await back;out.push(o)}
  return out});
const same=(a,b,m)=>assert.deepEqual([...a].sort(),[...b].sort(),m);
for(const id of IDS)test(`every pressable number opens that many plays, the right ones: ${id}`,async()=>{const t=T(id),{p,done}=await open('#/'+id);await press(p,'[data-day="all"]');let n=0;
  for(const g of t.games){await type(p,`#/${id}/game/${g.id}`);const st=await p.evaluate(()=>window.sf.state()),B=await pressAll(p),sc=story(g);assert.ok(B.length>=6,'buttons on '+g.id);
    for(const b of B){const w=`${id} ${g.id} "${b.text}"`;n++;assert.ok(b.count>0,w+' opens');assert.equal(new Set(b.ids).size,b.count,w+' plays are all different');assert.equal(b.index,b.at+1,w+' starts at the right play');assert.equal(b.pressed,b.count,w+' group button');
      if(b.score){const q=sc.parts.find(x=>x.kind===b.score);same(b.ids,q.us.made?q.us.ids:q.them.ids,w);assert.ok(b.text.includes(`${q.us.made} of ${q.us.tries}`)&&b.text.includes(`${q.them.made} of ${q.them.tries}`),w);continue}
      if(b.key.startsWith('pts:')){const c=b.key.slice(4),l=g.events.filter(e=>e.team===c&&pts(e));assert.equal(+b.num,l.reduce((a,e)=>a+pts(e),0),w);same(b.ids,l.map(e=>e.id),w);continue}
      if(b.key.startsWith('u:')){const m=b.key.match(/M\d\d/)[0],r=recount(m,t.games[at(t,b.key.split(':').at(-1))],'us');same(b.ids,r[b.side],w);assert.match(b.text,/^\d+ plays?$/,w);assert.equal(+b.text.match(/\d+/)[0],b.count,w);continue}
      if(b.claim){const c=st.claims.find(x=>x.id===b.claim),r=recount(c.measure,g,c.side);same(b.ids,r[b.side],w);assert.equal(+b.num,b.side==='for'?r.num:r.against.length,w)}
      if(b.cls==='num'){const on=b.label.match(/on (\d+) plays?$/);assert.equal(on?+on[1]:+b.num,b.count,w)}
      else if(/^(Watch|See)/.test(b.text))assert.equal(+b.text.match(/\d+/)[0],b.count,w)}}
  assert.ok(n>200,'pressed '+n);await done()});
test('"See N" next to a usual game opens N plays, or says on the button that N is points',async()=>{const wrong=[];await Promise.all(L.map(async t=>{const{p,done}=await open('#/'+t.id);await press(p,'[data-day="all"]');
  for(const[i,g]of t.games.entries()){if(i<5)continue;await type(p,`#/${t.id}/game/${g.id}`);for(const b of await p.$$eval('#main [data-open^="u:"]',a=>a.map(b=>{b.click();const d=document.querySelector('#player');return{text:b.textContent,key:b.dataset.open,count:+d.dataset.count}})))if(!/point/.test(b.text)&&+b.text.match(/\d+/)[0]!==b.count)wrong.push(`${t.id} ${g.id}: "${b.text}" opens ${b.count} (${b.key})`);
    await p.evaluate(()=>document.querySelector('#player').open&&document.querySelector('#player [data-act="close"]').click())}await done()}));
  assert.equal(wrong.length,0,`${wrong.length} buttons, such as\n`+wrong.slice(0,4).join('\n'))});

// ---------- 4 ----------
for(const id of IDS)test(`picked fixes are counted right in every later game: ${id}`,async()=>{const t=T(id),{p,done}=await open(`#/${id}/game/${T(id).games[T(id).today-1].id}`);let checked=0;
  for(let i=t.today-1;i<t.games.length;i++){const now=t.games[i];
    if(i>=t.today){const st=await store(p,id);assert.equal(st.today,i+1,'the day moved one game');assert.ok((await text(p,'#s-top h1')).includes(nm(t,now.opp)));
      const F=await p.$$eval('#s-follow .followed',a=>a.map(e=>({head:e.querySelector('h3').innerText,verdict:e.querySelector('.state').innerText+' '+e.querySelector('.state+.body').innerText,bars:[...e.querySelectorAll('.bar b')].map(b=>b.innerText),nums:[...e.querySelectorAll('.num')].map(b=>[b.dataset.side,+b.querySelector('b').innerText]),text:e.innerText.replace(/\s+/g,' ')})));
      assert.deepEqual(F.map(f=>f.head),st.picks.map(f=>f.head));
      for(const[k,f]of st.picks.entries()){const w=want(t,f,i),x=F[k],r=recount(f.measure,now,f.side);checkVerdict(x.verdict,f.measure,w,`${id} ${f.id} in report ${now.id}`);assert.ok(x.text.includes(day(t.games[at(t,f.triggerGame)].date)));
        assert.deepEqual([f.baseline.num,f.baseline.den],[w.b.num,w.b.den],'baseline: earlier games, not the trigger game');
        for(const[side,n]of x.nums)assert.equal(n,side==='for'?r.num:r.against.length,`${f.id} tonight ${side}`);checked++}
      for(const f of st.picks){await type(p,`#/${id}/fix/${f.id}`);await checkFixPage(p,t,f,i)}
      await type(p,'#/'+id);for(const f of st.picks){const s=await text(p,`[data-fix="${f.id}"]`),k=want(t,f,i);assert.ok(s.includes(one(k.games.length,'game')+' since you picked it'),s);await type(p,`#/${id}/fix/${f.id}`);const lead=(await text(p,'#s-fixpage .state'));assert.ok(s.includes(lead),`${s} / ${lead}`);await type(p,'#/'+id)}
      await type(p,`#/${id}/game/${now.id}`)}
    for(const h of await p.$$eval('#s-fix [data-do="pick"][aria-pressed="false"]',a=>a.map(b=>b.dataset.id)))await pick(p,h);
    if(i<t.games.length-1)await nextGame(p)}
  assert.ok(checked>=12,'verdicts checked '+checked);await done()});

// ---------- 5 ----------
const CASES=[['exc-m',9,'M07'],['exc-m',9,'M17'],['smp-w',7,'M10'],['smp-w',8,'M09'],['lak-m',7,'M06'],['smp-w',8,'M11']];
for(const[id,k,m]of CASES)test(`a corrected play on the fix page changes it there and later, undo restores: ${id} ${m}`,async()=>{const t=T(id),{p,done}=await open(`#/${id}/game/${t.games[k].id}`),claim=`${t.games[k].id}-${m}-tonight`;await pick(p,claim);for(let j=0;j<3;j++)await nextGame(p);
  await press(p,'#s-follow [data-do="fixpage"]');const f=(await store(p,id)).picks[0],now=k+3;assert.equal(f.measure,m);const a=await checkFixPage(p,t,f,now);
  await press(p,`#s-fixpage li[data-game="${t.games[k+2].id}"] [data-open]`);const ev=await markWrong(p);assert.ok(t.games[k+2].events.some(e=>e.id===ev));assert.deepEqual(await readFix(p),a,'questioned changes nothing');
  await accept(p,ev);const C=acc(await store(p,id)),b=await checkFixPage(p,t,f,now,C);assert.notEqual(b.verdict,a.verdict);
  const log=await text(p,'#log');assert.doesNotMatch(log,/No number on this page/,`the verdict went from "${a.verdict}" to "${b.verdict}" but the page says: ${log}`);
  const later=async(corr,i)=>{await type(p,`#/${id}/game/${t.games[i].id}`);checkVerdict(await text(p,'#s-follow'),m,want(t,f,i,corr),`${t.games[i].id} report`)};
  await later(C,now);await nextGame(p);checkVerdict(await text(p,'#s-follow'),m,want(t,f,now+1,C),'next report');await type(p,`#/${id}/fix/${f.id}`);await checkFixPage(p,t,f,now+1,C);
  await p.reload();await checkFixPage(p,t,f,now+1,C);await press(p,'[data-do="undo"]');await checkFixPage(p,t,f,now+1,[]);await later([],now+1);await later([],now);await type(p,'#/'+id);
  const rows=await p.$$eval('[data-game]',a=>a.map(e=>[e.dataset.game,e.innerText]));for(const[g,s]of rows){const i=at(t,g);if(i>=5)assert.equal(+(s.match(/(\d+) fix/)?.[1]??0),fixesOf(t,i).length,g+' fixes after undo')}await done()});
test('a fix picked after an earlier game was corrected starts from the corrected count, as the page shows it',async()=>{const t=T('exc-m'),{p,done}=await open('#/exc-m/game/g10');
  await p.locator('[data-claim="g10-M07-tonight"] summary').click();await press(p,'[data-open="u:g10-M07-tonight:g9"]');const ev=await markWrong(p);await accept(p,ev);const C=acc(await store(p,'exc-m')),shown=await text(p,'[data-claim="g10-M07-tonight"] .games li:nth-child(9)');
  const r=recount('M07',fixEvents(t.games[8],C));assert.ok(shown.includes(`${r.num} in ${r.den}`)||shown.includes('See '+r.num),shown);await pick(p,'g10-M07-tonight');const f=(await store(p,'exc-m')).picks[0],w=tot('M07','us',t.games.slice(0,9).map(g=>fixEvents(g,C)));
  assert.deepEqual([f.baseline.num,f.baseline.den],[w.num,w.den],'baseline num, den');await done()});
test('the season list recounts fixes after a correction, and forgets it after Start over',async()=>{
  // a team and game with one play whose removal changes the number of fixes, and one whose removal does not; both can be opened from the report
  let F=null;for(const t of L)for(let i=5;i<t.today&&!F;i++){const fx=fixesOf(t,i),try1=[...new Set(fx.flatMap(c=>[...c.result.for,...c.result.against]))].map(id=>({id,n:fixesOf(t,i,[{id:'x',eventId:id,field:'deleted',from:false,to:true,status:'accepted'}]).length}));const A=try1.find(x=>x.n!==fx.length),B=try1.find(x=>x.n===fx.length);if(A&&B)F={t,i,A,B,n0:fx.length}}
  assert.ok(F,'found plays to test with');const{t,i,A,B,n0}=F,g=t.games[i],home='#/'+t.id,{p,done}=await open(home),cnt=async()=>+((await text(p,`[data-game="${g.id}"]`)).match(/(\d+) fix/)?.[1]??0);
  const kill=async ev=>{await type(p,`${home}/game/${g.id}`);assert.ok(await p.evaluate(ev=>{const d=document.querySelector('#player');for(const b of document.querySelectorAll('#s-fix .num')){b.click();const nx=d.querySelector('[data-act="next"]');for(;;){if(d.dataset.eventId===ev)return true;if(nx.disabled)break;nx.click()}}return false},ev),'the play can be reached');await markWrong(p);await accept(p,ev);await type(p,home)};
  const at0=`${t.id} ${g.id}`;assert.equal(await cnt(),n0);await kill(A.id);assert.equal(await cnt(),A.n,at0+' after the first correction');await press(p,'[data-day="reset"]');assert.equal(await cnt(),n0,at0+' after Start over');
  await kill(B.id);await type(p,`${home}/game/${g.id}`);assert.equal(await p.locator('#s-fix article').count(),B.n);await type(p,home);assert.equal(await cnt(),B.n,`${at0}: removed ${A.id}, Start over, removed ${B.id}. The report has ${B.n} fixes, so the list must say ${B.n}`);await done()});
test('"What changed" names the game a corrected play is from when another game is open',async()=>{const{p,done}=await open('#/exc-m/game/g10');await press(p,'[data-claim="g10-M07-tonight"] .num');const ev=await markWrong(p);await accept(p,ev);await nextGame(p);const s=await text(p,'#log .change:first-of-type');assert.match(s,/Sample State/,`in the Northfield Tech report the log says "${s}"`);await done()});

// ---------- 6 ----------
test('picks, answers, corrections and the day survive a reload; Start over clears only that team',async()=>{const{p,done}=await open('#/exc-m/game/g10');await pick(p,'g10-M07-tonight');await press(p,'[data-do="practised"][data-v="yes"]');await press(p,'[data-claim="g10-M17-tonight"] .num');const ev=await markWrong(p);await accept(p,ev);await nextGame(p);
  await type(p,'#/lak-m/game/g8');await pick(p,'g8-M09-tonight');await nextGame(p);const a=[await store(p,'exc-m'),await store(p,'lak-m')];assert.equal(a[0].picks[0].practised,'yes');assert.equal(acc(a[0]).length,1);
  const screens=['#/','#/exc-m','#/exc-m/game/g10','#/exc-m/game/g11',`#/exc-m/fix/${a[0].picks[0].id}`,'#/lak-m','#/lak-m/game/g9'],read=async()=>{const o={};for(const h of screens){await type(p,h);o[h]=await text(p)}return o},x=await read();assert.equal((x['#/'].match(/Working on 1 fix/g)??[]).length,2);
  await p.reload();await p.waitForSelector('#main h1');const pickT=s=>[s.today,s.picks,s.corrections,s.changes,s.practice];assert.deepEqual([pickT(await store(p,'exc-m')),pickT(await store(p,'lak-m'))],a.map(pickT));assert.deepEqual(await read(),x);
  await type(p,'#/exc-m');await press(p,'[data-day="reset"]');for(const re of[0,1]){const e=await store(p,'exc-m');assert.deepEqual([e.today,e.picks,e.corrections,e.changes],[10,[],[],[]]);assert.deepEqual(pickT(await store(p,'lak-m')),pickT(a[1]));if(!re)await p.reload()}
  await type(p,`#/exc-m/fix/${a[0].picks[0].id}`);assert.match(await text(p),/Nothing yet/);await done()});
// one coach's walk, with the page alone or inside a frame
async function walk(p,f){const go=async(s,w)=>{await f.locator(s).first().click();await f.locator(w).first().waitFor()};await f.locator('[data-team]').first().waitFor();await go('[data-team="exc-m"]','[data-day]');await go('.latest','#s-top h1');
  await go('[data-claim="g10-M07-tonight"] .num','#player[open]');await go('#player [data-act="next"]','#player[data-index="2"]');await f.locator('#player [data-act="close"]').click();await f.locator('#player').waitFor({state:'hidden'});await p.waitForTimeout(150);
  assert.match(await f.locator('#s-top h1').innerText(),/Sample State/,'still on the report after closing the player');
  await go('[data-do="pick"][data-id="g10-M07-tonight"]','#bar.stick');await go('#bar [data-do="next"]','#s-follow .state');assert.match(await f.locator('#s-top h1').innerText(),/Northfield Tech/);const t=T('exc-m'),F={measure:'M07',side:'us',triggerGame:'g10'};
  checkVerdict(await f.locator('#s-follow').innerText(),'M07',want(t,F,10),'walk');await go('#s-follow [data-do="fixpage"]','#s-fixpage li[data-game]');await go('#s-fixpage [data-do="opengame"]','#s-top h1');await go('#crumb a','[data-fix]');await go('#crumb a','[data-team]');assert.match(await f.locator('[data-team="exc-m"]').innerText(),/Working on 1 fix/)}
test('works with localStorage blocked, and when saving fails',async()=>{for(const init of[()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('denied','SecurityError')}}),()=>{Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}},()=>{try{localStorage.setItem('sfsports.app.1','{"exc-m":')}catch{}}]){const{p,done}=await open('#/',{init});await walk(p,p);await done()}});
test('works inside a sandboxed frame that allows scripts only',async()=>{const ctx=await br.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await ctx.newPage(),bad=[];p.setDefaultTimeout(5000);p.on('pageerror',e=>bad.push(e.message));p.on('console',m=>m.type()==='error'&&bad.push(m.text()));p.on('request',r=>/^(https?|file):/.test(r.url())&&bad.push('request '+r.url()));
  await p.setContent('<meta name="viewport" content="width=device-width"><body style="margin:0"><iframe sandbox="allow-scripts" style="border:0;width:100%;height:840px"></iframe>');await p.evaluate(h=>{document.querySelector('iframe').srcdoc=h},readFileSync(FILE,'utf8'));await walk(p,p.frameLocator('iframe'));assert.deepEqual(bad,[]);await ctx.close()});

// ---------- 7 ----------
test('Back returns to the last screen and place, and closes the player first',async()=>{const{p,done}=await open();await press(p,'[data-team="smp-w"]');await p.waitForSelector('[data-day]');await press(p,'[data-game="g3"]');await p.waitForSelector('#s-top');assert.equal(await p.evaluate(()=>scrollY),0,'a link starts at the top');await p.waitForTimeout(200);
  await p.goBack();await p.waitForSelector('[data-day]');const y=await p.evaluate(()=>scrollY);assert.ok(y>100,'back to the same place in the list, got '+y);await p.waitForTimeout(150);
  await press(p,'.latest');await p.waitForSelector('#s-fix .num');await press(p,'#s-fix .num');assert.ok(await playerNow(p));await p.goBack();await p.waitForFunction(()=>!document.querySelector('#player').open);assert.ok(await p.$('#s-fix'),'still the report');
  await press(p,'#s-fix .num');await closeP(p);await p.waitForTimeout(100);await p.goBack();await p.waitForSelector('[data-day]');await p.goBack();await p.waitForSelector('[data-team]');await p.goForward();await p.waitForSelector('[data-day]');
  await press(p,'.latest');await p.waitForSelector('#s-fix .num');await press(p,'#s-fix .num');await type(p,'#/lak-m');assert.equal(await playerNow(p),null,'a new address closes the player');assert.match(await text(p,'h1'),/Lakeside/);await done()});
test('wrong addresses give a working screen',async()=>{for(const[h,re]of[['#/nope',/Your teams/],['#/__proto__',/Your teams/],['#///',/Your teams/],['#%E0%A4%A',/Your teams/],['#/exc-m/game/g99',/Games/],['#/exc-m/game/',/Games/],['#/exc-m/game/constructor',/Games/],['#/exc-m/fix/nope',/Games/],['#/exc-m/zzz/g1',/Games/],['#/smp-w/game/g3/extra',/Lakeside/],['#/%3Cimg src=x onerror=alert(1)%3E',/Your teams/]]){const{p,done}=await open(h);assert.match(await text(p),re,h);
  await p.locator('[data-team],[data-game],#crumb a').first().click();await p.waitForTimeout(60);assert.ok((await text(p)).length>50);await done()}});
test('the same fix in two games is one pick; dropping it frees it; picking twice undoes',async()=>{const{p,done}=await open('#/exc-m/game/g10');await pick(p,'g10-M03-tonight');await pick(p,'g10-M07-tonight');await pick(p,'g10-M07-tonight');assert.deepEqual((await store(p,'exc-m')).picks.map(f=>f.claimId),['g10-M03-tonight'],'second press undoes');
  for(let i=0;i<3;i++)await nextGame(p);assert.equal(await p.locator('[data-claim="g13-M03-tonight"] [data-do="pick"]').count(),0);await press(p,'[data-claim="g13-M03-tonight"] [data-do="fixpage"]');await p.waitForSelector('#s-fixpage');assert.match(await text(p),/Picked after the Sample State game, Dec 10/);
  const addr=await p.evaluate(()=>location.hash);await press(p,'[data-do="drop"]');await p.waitForSelector('[data-day]');assert.equal((await store(p,'exc-m')).picks.length,0);assert.match(await text(p),/Nothing yet/);await p.goBack();await p.waitForTimeout(80);assert.equal(await p.locator('#s-fixpage').count(),0);await type(p,addr);assert.match(await text(p),/Games/);
  await type(p,'#/exc-m/game/g13');assert.match(await text(p,'#s-follow'),/No fix was picked/);await pick(p,'g13-M03-tonight');const f=(await store(p,'exc-m')).picks;assert.deepEqual(f.map(x=>x.triggerGame),['g13']);await type(p,'#/exc-m/game/g10');assert.equal(await p.locator('[data-claim="g10-M03-tonight"] [data-do="fixpage"]').count(),1);await done()});
test('the last game has no Next game; Next from an old report does not move the day',async()=>{await Promise.all(L.map(async t=>{const{p,done}=await open('#/'+t.id);await type(p,`#/${t.id}/game/g3`);await nextGame(p);assert.ok((await text(p,'#s-top h1')).includes(nm(t,t.games[3].opp)));assert.equal((await store(p,t.id)).today,t.today);
  await type(p,'#/'+t.id);for(let i=t.today;i<t.games.length;i++)await press(p,'[data-day="next"]');assert.ok(await p.locator('[data-day="next"]').isDisabled());assert.equal(await p.locator('[data-game]').count(),t.games.length);
  await press(p,'.latest');await p.waitForSelector('#bar');const b=p.locator('#bar [data-do="next"]');assert.ok(await b.isDisabled());await b.click({force:true});await p.evaluate(()=>document.querySelector('#bar [data-do="next"]').click());assert.ok((await text(p,'#s-top h1')).includes(nm(t,t.games.at(-1).opp)));assert.match(await text(p,'#bar'),/last game/);
  const f=fixesOf(t,t.games.length-1)[0];await pick(p,f.id);await type(p,`#/${t.id}/fix/fix-${f.id}`);assert.match(await text(p),/No game has been played since/);await done()}))});

// ---------- 8 ----------
const look=(p,where)=>p.evaluate(where=>{const out=[],dlg=document.querySelector('#player[open]'),root=dlg||document.body;
  if(document.documentElement.scrollWidth>390||document.body.scrollWidth>390||(dlg&&dlg.querySelector('.p-in').scrollWidth>dlg.querySelector('.p-in').clientWidth))out.push(where+': sideways scroll');
  const vis=e=>e.checkVisibility({visibilityProperty:true})&&!e.closest('.sr,[hidden]');
  for(const e of root.querySelectorAll('a,button,summary,input,select,[role="button"],[tabindex="0"]'))if(vis(e)){const r=e.getBoundingClientRect();if(r.width<43.9||r.height<43.9)out.push(`${where}: "${e.innerText.slice(0,30)}" is ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);if(r.right>390.5||r.left<-.5)out.push(`${where}: "${e.innerText.slice(0,30)}" runs off the side`)}
  const rgb=s=>{const m=s.match(/[\d.]+/g).map(Number);return{c:m.slice(0,3),a:m[3]??1}},lum=c=>{const[a,b,d]=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a+.7152*b+.0722*d};
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode,e=n.parentElement;if(!n.data.trim()||!vis(e)||e.closest('svg,script,style'))continue;let b=e,bg=[255,255,255];for(;b;b=b.parentElement){const x=rgb(getComputedStyle(b).backgroundColor);if(x.a===1){bg=x.c;break}}
    let op=1;for(let q=e;q;q=q.parentElement)op*=+getComputedStyle(q).opacity;const fg=rgb(getComputedStyle(e).color).c.map((v,i)=>v*op+bg[i]*(1-op)),[x,y]=[lum(fg),lum(bg)].sort((a,b)=>b-a),k=(x+.05)/(y+.05);if(k<4.5)out.push(`${where}: "${n.data.trim().slice(0,30)}" contrast ${k.toFixed(2)}`)}
  return out},where);
test('fits the phone, big enough to press, readable, on every kind of screen',async()=>{await Promise.all(L.map(async t=>{const{p,done}=await open(),bad=[],see=async w=>bad.push(...await look(p,t.id+' '+w));await see('team list');await type(p,'#/'+t.id);await see('season');
  const last=t.games[t.today-1];await type(p,`#/${t.id}/game/${last.id}`);for(const f of fixesOf(t,t.today-1))await pick(p,f.id);await press(p,'#s-fix .num');await see('player');await press(p,'#player [data-act="wrong"]');await see('player, wrong');await p.locator('#player button',{hasText:'Wrong player'}).click();await see('player, who');const{ev}=await playerNow(p);await press(p,'#player .chip:has-text("It did not happen")');await closeP(p);await press(p,'[data-do="disagree"]');
  await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>{d.open=true}));if(await p.locator('[data-do="all"]').count())await press(p,'[data-do="all"]');await see('report, all open');await accept(p,ev);await see('report, corrected');
  for(let i=t.today;i<t.games.length;i++){await nextGame(p);await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>{d.open=true}));await see('report '+t.games[i].id)}
  const F=(await store(p,t.id)).picks;for(const f of F){await type(p,`#/${t.id}/fix/${f.id}`);await see('fix page '+f.measure)}
  await type(p,'#/'+t.id);await see('season, end');for(const g of['g1','g4']){await type(p,`#/${t.id}/game/${g}`);await see('report '+g)}assert.deepEqual([...new Set(bad)],[]);await done()}))});
});

test('practice sheet: every pick, at most four different plays from the game it was picked after, notes kept, nothing off the side',async()=>{const{p,bad,done}=await open('#/exc-m/game/g10');
  for(let i=0;i<3;i++)await p.locator('[data-do="pick"]').nth(i).click();await press(p,'[data-do="sheet"]');await p.waitForSelector('[data-sheet]');assert.equal(await p.locator('[data-sheet]').count(),3);
  const g=T('exc-m').games[9];for(let i=0;i<3;i++){const ids=await p.locator('[data-sheet]').nth(i).locator('.play').evaluateAll(a=>a.map(b=>b.dataset.key.split(':').at(-1)));assert.ok(ids.length>=1&&ids.length<=4);assert.equal(new Set(ids).size,ids.length);assert.ok(ids.every(x=>g.events.some(e=>e.id===x)))}
  await p.locator('textarea').first().fill('Two-hand catch <b>');await p.reload();await p.waitForSelector('textarea');assert.equal(await p.locator('textarea').first().inputValue(),'Two-hand catch <b>');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth)<=390);assert.deepEqual(bad,[]);await done()});
