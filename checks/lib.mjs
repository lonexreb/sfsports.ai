// Checker's own helpers. Builders must not read this folder.
import {readFileSync,existsSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';
export const REPO=process.env.SF_REPO||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const load=m=>import(pathToFileURL(path.join(REPO,'engine',m+'.mjs')).href);
export const season=()=>JSON.parse(readFileSync(path.join(REPO,'games/season.json'),'utf8'));
export const clone=x=>JSON.parse(JSON.stringify(x));
export const IDS=Array.from({length:17},(_,i)=>'M'+String(i+1).padStart(2,'0'));
export const secs=c=>{const[a,b]=c.split(':');return a*60+ +b};
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
export const pts=e=>!e.made?0:e.type==='ft'?1:e.type==='shot'?(e.kind==='three'?3:2):0;

// ---------- independent recount (second implementation, from MEASURES.md only) ----------
// Works on "chances": walk events, keep one open possession.
export function cut(g){
  const out=[];let open=null,since=null,from=0,early=[];const ev=[...g.events].sort((a,b)=>a.seq-b.seq);
  const close=(e,how)=>{if(open){open.how=how;open.end=e.clock;open.endSeq=e.seq;out.push(open)}open=null;since=e.clock;from=e.seq;early=[]};
  ev.forEach((e,i)=>{
    if(e.type==='start'){open=null;since=e.clock;return}
    if(e.type==='end'){close(e,'period');return}
    if(['shot','ft','turnover'].includes(e.type)){
      if(open&&open.team!==e.team){close(e,'handover');out.at(-1).endSeq=ev[i-1].seq;from=ev[i-1].seq} // only through a correction; 1.1: ends when the other team next acts, so at that clock
      open??={team:e.team,period:e.period,start:since,ev:[],pts:0,late:0,orb:early.filter(t=>t===e.team).length,first:null,from}; // a rebound whose shot was corrected away still belongs to the possession
      open.ev.push(e);const p=pts(e);open.pts+=p;if(open.orb)open.late+=p;
      if(e.type==='shot'&&open.first===null){open.first=secs(open.start)-secs(e.clock);open.firstId=e.id}
      if(e.type==='turnover')close(e,'turnover');
      else if(e.type==='ft'&&e.made&&e.n===e.of)close(e,'ft');
      else if(e.type==='shot'&&e.made){
        let bonus=false;
        for(let j=i+1;j<ev.length&&ev[j].clock===e.clock&&ev[j].period===e.period;j++){
          if(ev[j].type==='ft'){bonus=ev[j].team===e.team;break}
          if(['shot','turnover','rebound','end'].includes(ev[j].type))break}
        if(!bonus)close(e,'shot')}
    }else if(e.type==='rebound'){if(e.off){if(open)open.orb++;else early.push(e.team)}else close(e,'def_rebound')}
  });
  return out}
const ids=a=>a.map(e=>e.id).sort();
export function recount(id,g,side='us'){
  const A=side==='us'?g.us:g.opp,B=side==='us'?g.opp:g.us,E=g.events,P=cut(g);
  const mine=P.filter(p=>p.team===A),theirs=P.filter(p=>p.team===B);
  const sh=E.filter(e=>e.type==='shot'&&e.team===A),two=sh.filter(e=>e.kind!=='three'),lay=e=>e.kind==='layup'||e.kind==='dunk'||e.kind==='tip'; // shapes version 2: a tip counts as a layup everywhere
  const to=E.filter(e=>e.type==='turnover'&&e.team===A),rb=(t,o)=>E.filter(e=>e.type==='rebound'&&e.team===t&&e.off===o);
  const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),R=(num,den,f=null,ag=null,parts)=>({num,den,value:den?num/den:null,for:f&&ids(f),against:ag&&ids(ag),parts});
  const part=l=>({num:l.filter(e=>e.made).length,den:l.length});
  switch(id){
    case'M01':return R(sum(mine,p=>p.pts),mine.length);
    case'M02':{const t=sh.filter(e=>e.kind==='three');return R(t.length,sh.length,t)}
    case'M03':return R(two.filter(lay).length,two.length,two.filter(lay),two.filter(e=>!lay(e)));
    case'M04':{const f=E.filter(e=>e.type==='ft'&&e.team===A);return R(f.length,sh.length,f,sh)}
    case'M05':{const m=sh.filter(e=>e.made);return R(m.length,sh.length,m,null,{layup:part(two.filter(lay)),other:part(two.filter(e=>!lay(e))),three:part(sh.filter(e=>e.kind==='three'))})}
    case'M06':return R(to.length,mine.length,to,[]);
    case'M07':{const s=to.filter(e=>e.steal!=null);return R(s.length,mine.length,s,to.filter(e=>e.steal==null))}
    case'M08':{let n=0;const f=[],cost=new Set();P.forEach((p,i)=>{const q=P.slice(i+1).find(x=>x.team===B&&x.period===p.period);/* 1.1: the opponent's next possession in the same period */if(p.team===A&&p.how==='turnover'&&q){n+=q.pts;f.push(...q.ev.filter(pts));if(q.pts)cost.add(p.ev.at(-1).id)}});return R(n,to.length,f,to.filter(e=>!cost.has(e.id)))}
    case'M09':return R(rb(A,true).length,rb(A,true).length+rb(B,false).length,rb(A,true),rb(B,false));
    case'M10':return R(rb(A,false).length,rb(A,false).length+rb(B,true).length,rb(A,false),rb(B,true));
    case'M11':{let ev=[];theirs.forEach(p=>{const o=E.find(e=>e.type==='rebound'&&e.off&&e.team===B&&e.seq>p.from&&e.seq<p.ev.at(-1).seq);if(o)ev.push(...p.ev.filter(e=>e.seq>o.seq&&pts(e)))});
      const led=r=>theirs.some(p=>p.from<r.seq&&r.seq<=p.endSeq&&p.ev.some(e=>e.seq>r.seq&&pts(e)));return R(sum(theirs,p=>p.late),theirs.length,ev,rb(B,true).filter(r=>!led(r)))}
    case'M12':{const s=mine.filter(p=>p.first!==null);return{...R(s.filter(p=>p.first<=8).length,s.length),firstIds:s.filter(p=>p.first<=8).map(p=>p.firstId)}}
    case'M13':{const s=mine.filter(p=>p.first!==null),q=s.filter(p=>p.first<=8),w=s.filter(p=>p.first>8);return R(sum(s,p=>p.pts),s.length,null,null,{quick:{num:sum(q,p=>p.pts),den:q.length},slow:{num:sum(w,p=>p.pts),den:w.length}})}
    case'M14':{const m=sh.filter(e=>e.made),a=m.filter(e=>e.assist!=null),pr={};a.forEach(e=>{const k=e.assist+'>'+e.player;pr[k]=(pr[k]||0)+1});return R(a.length,m.length,a,m.filter(e=>e.assist==null),pr)}
    case'M15':{const L={};const on=new Set(g.starters[A]);const own=new Map();P.forEach(p=>p.ev.forEach(e=>own.set(e.id,p)));const seen=new Set();
      for(const e of E){if(e.type==='sub'&&e.team===A){on.delete(e.out);on.add(e.in)}const p=own.get(e.id);if(p&&!seen.has(p)){seen.add(p);const k=[...on].sort().join('-');L[k]??={for:0,against:0,possessions:0};if(p.team===A){L[k].for+=p.pts;L[k].possessions++}else L[k].against+=p.pts}}
      return R(sum(mine,p=>p.pts),mine.length,null,null,L)}
    case'M16':return R(sum(theirs,p=>p.pts),theirs.length);
    case'M17':{const f=E.filter(e=>e.type==='ft'&&e.team===B);return R(f.length,theirs.length,f)}
  }}
export function fixEvents(g,corr){const c=clone(g);for(const k of corr){if(k.status!=='accepted')continue;const e=c.events.find(x=>x.id===k.eventId);if(e)e[k.field]=k.to}c.events=c.events.filter(e=>e.deleted!==true);return c}
// everything except `unclear`, at any depth: the one thing a questioned correction may change (clarification 1.2)
export const noUnclear=x=>JSON.parse(JSON.stringify(x,(k,v)=>k==='unclear'?undefined:v));
export const near=(a,b)=>a===b||(a!=null&&b!=null&&Math.abs(a-b)<1e-9);

export const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);Object.values(o).forEach(freeze)}return o};
export const listLen=x=>Array.isArray(x)?x.length:x;
export const claimsOf=r=>[...r.fixes,...(r.good?[r.good]:[])];

// ---------- compact hand-written games. A = us (AAA), B = opponent (BBB) ----------
// "clock A 4 three+ a11" | "clock B 2 to s4" | "clock A team off" | "clock A 4 ft- 1/2" | "clock B 3 foul" | "clock A sub 12 4" (in out) | "clock start" | "clock end"
export function game(id,lines,final,extra={}){
  let per=0,seq=0;const T={A:'AAA',B:'BBB'};
  const events=lines.map(l=>{const w=l.trim().split(/\s+/),e={id:`${id}-${++seq}`,seq};
    if(w[1]==='start')per++;Object.assign(e,{period:per,clock:w[0],team:T[w[1]]??null,type:w[1],player:null});
    if(w[1]==='start'||w[1]==='end')return e;
    if(w[2]==='sub')return{...e,type:'sub',in:w[3],out:w[4]};
    e.player=w[2]==='team'?null:w[2];const k=w[3],x=w[4];
    if(k==='off'||k==='def')return{...e,type:'rebound',off:k==='off'};
    if(k==='foul')return{...e,type:'foul'};
    if(k==='to')return{...e,type:'turnover',steal:x?x.slice(1):null};
    const made=k.endsWith('+'),kind=k.slice(0,-1);
    if(kind==='ft'){const[n,of]=x.split('/').map(Number);return{...e,type:'ft',made,n,of}}
    return{...e,type:'shot',kind,made,assist:x?x.slice(1):null,loc:{x:0,y:5}}});
  return{id,date:'2026-01-01',home:'AAA',away:'BBB',us:'AAA',opp:'BBB',final:{AAA:final[0],BBB:final[1]},starters:{AAA:['4','11','23','30','5'],BBB:['1','2','3','4','5']},events,
    links:events.filter(e=>['shot','ft','rebound','turnover','foul'].includes(e.type)).map((e,i)=>({eventId:e.id,start:i*20,end:i*20+10,status:'strong',by:'rule'})),...extra}}
export const roster=['4','11','23','30','12','5','15','21','32','1','2','3'];
export const wrap=(games,x={})=>({version:1,us:'AAA',teams:{AAA:{name:'Alder College',roster:roster.map(no=>({no,name:'A. P'+no}))},BBB:{name:'Birch State',roster:roster.map(no=>({no,name:'B. Q'+no}))}},games,fixes:[],tonight:games.at(-1).id,next:null,...x});

// ---------- luck-only seasons: every possession drawn from one common pool ----------
let POOL;
export function pool(){
  if(POOL)return POOL;const s=season(),P={us:{b:[],d:[]},opp:{b:[],d:[]}};
  for(const g of s.games){if(g.id===s.next)continue;let from=0;const ev=[...g.events].sort((a,b)=>a.seq-b.seq);
    for(const p of cut(g)){const evs=ev.filter(e=>e.seq>from&&e.seq<=p.endSeq&&!['start','end','sub','timeout'].includes(e.type));from=p.endSeq;if(p.how==='period')continue;
      const side=p.team===g.us?'us':'opp',t0=secs(evs[0].clock),d=secs(p.start)-t0;if(d<0)continue;
      P[side].b.push({pts:p.pts,evs:evs.map(e=>({...e,mine:e.team===p.team,off0:t0-secs(e.clock)})),len:t0-secs(p.end),
        to:p.how==='turnover',steal:evs.some(e=>e.steal!=null),ft:evs.some(e=>e.type==='ft'),orb:p.orb,late:p.late,lay:evs.some(e=>e.kind==='layup'||e.kind==='dunk')});P[side].d.push(d)}}
  return POOL=P}
const clk=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;
// opt.tonight(side,block)->weight 0..1 plants a real effect in the last game; opt.link(block,R,delay)->delay plants a quick-shot pattern
export function luckSeason(seed,n=9,opt={}){
  const P=pool(),R=rng(seed),base=season(),opps=Object.keys(base.teams).filter(c=>c!==base.us&&c!=='SMP');let eid=0;const games=[];
  for(let k=0;k<n;k++){const tn=k===n-1,us=base.us,opp=tn?'SMP':opps[k%opps.length],ev=[],score={[us]:0,[opp]:0};let left=0,per=0;
    const add=e=>ev.push({id:`L${++eid}`,seq:ev.length+1,period:per,...e});
    const draw=side=>{for(let i=0;;i++){const b=P[side].b[Math.floor(R()*P[side].b.length)];if(!tn||!opt.tonight||i>60||R()<opt.tonight(side,b))return b}};
    const half=(len,first)=>{per++;left=len;add({clock:clk(left),team:null,type:'start',player:null});let side=first;
      for(;;){const b=draw(side);let d=P[side].d[Math.floor(R()*P[side].d.length)];if(opt.link&&side==='us')d=opt.link(b,R,d);
        if(d+b.len>=left)break;const t0=left-d,me=side==='us'?us:opp,ot=side==='us'?opp:us;
        for(const{id,seq,period,mine,off0,...e}of b.evs){const x={...e,clock:clk(t0-off0),team:mine?me:ot};if(opt.noClock&&x.type==='rebound'){x.clock=ev.at(-1).clock;x.noClock=true}add(x);if(mine)score[me]+=pts(x)}
        left=t0-b.len;side=side==='us'?'opp':'us'}
      add({clock:'00:00',team:null,type:'end',player:null})};
    const f=R()<.5?'us':'opp';const flip=f==='us'?'opp':'us';if(opt.quarters){half(600,f);half(600,flip);half(600,flip);half(600,f)}else{half(1200,f);half(1200,flip)}while(score[us]===score[opp])half(300,R()<.5?'us':'opp');
    games.push({id:'L'+seed+'g'+(k+1),date:new Date(Date.UTC(2026,10,1+k*3)).toISOString().slice(0,10),home:k%2?opp:us,away:k%2?us:opp,us,opp,final:score,...(opt.quarters?{format:{periods:4,minutes:10,overtime:5},problems:[]}:{}),starters:{[us]:base.games[0].starters[us],[opp]:base.games[0].starters[us].slice()},events:ev,
      links:ev.filter(e=>['shot','ft','rebound','turnover','foul'].includes(e.type)).map((e,i)=>({eventId:e.id,start:i*15,end:i*15+10,status:'strong',by:'rule'}))})}
  return{version:opt.quarters?2:1,note:'Invented',us:base.us,teams:base.teams,games,fixes:[],tonight:games.at(-1).id,next:null}}
// planted effects used to get a wide spread of real claims
export const BIAS={
  M07:(s,b)=>s==='us'?(b.steal?1:.3):1, M06:(s,b)=>s==='us'?(b.to&&!b.steal?1:.3):1, M10:(s,b)=>s==='opp'?(b.orb?1:.3):1,
  M17:(s,b)=>s==='opp'?(b.ft?1:.3):1, M04:(s,b)=>s==='us'?(b.ft?.08:1):1, M03:(s,b)=>s==='us'?(b.lay?.25:1):1,
  M09:(s,b)=>s==='us'?(b.orb?.1:1):1, M11:(s,b)=>s==='opp'?(b.late?1:.25):1, M08:(s,b)=>s==='opp'?(b.pts?1:.35):(b.to?1:.4), G09:(s,b)=>s==='us'?(b.orb?1:.3):1};
export function claimPool(findClaims,rounds=6){const out=[];for(let r=0;r<rounds;r++)for(const[i,k]of Object.keys(BIAS).entries()){const s=luckSeason(9000+r*50+i,9,{tonight:BIAS[k]});for(const c of claimsOf(findClaims(s,s.tonight)))out.push({c,s})}return out}
export const patternSeason=(seed=77)=>luckSeason(seed,7,{link:(b,R,d)=>b.pts===0&&R()<.5?3+Math.floor(R()*4):b.pts&&d<=8?14:d});
// what would be usual from tonight's number of chances (clarification 1.2)
export function usual(c,s){const i=s.games.findIndex(g=>g.id===c.gameIds[0]),v=s.games.slice(0,i).map(g=>recount(c.measure,g,c.side).value).filter(x=>x!==null),r=v.reduce((a,b)=>a+b,0)/v.length,d=recount(c.measure,s.games[i],c.side).den;return[r*d,...(c.measure==='M10'?[(1-r)*d]:[])]}
