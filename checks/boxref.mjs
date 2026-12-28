// The checker's own reading of a Sidearm page: box score rows by their data-label, and the raw play lines by column.
// Written from the pages, not from any builder code. Used to check a reader, never to help one.
import {readdirSync,readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url));
const ENT={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'-',rsquo:'’'};
export const text=s=>s.replace(/<[^>]*>/g,' ').replace(/&(#x?[0-9a-f]+|\w+);/gi,(m,k)=>k[0]==='#'?String.fromCodePoint(k[1]==='x'?parseInt(k.slice(2),16):+k.slice(1)):ENT[k]??m).replace(/\s+/g,' ').trim();
const cells=r=>[...r.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map(m=>({label:/data-label="([^"]*)"/.exec(m[1])?.[1],raw:m[2],t:text(m[2])}));
const two=s=>s.split('-').map(Number);
const line=c=>{const v=Object.fromEntries(c.filter(x=>x.label).map(x=>[x.label,x.t]));const[fgm,fga]=two(v.FG),[tpm,tpa]=two(v['3PT']),[ftm,fta]=two(v.FT),[oreb,dreb]=two(v['ORB-DRB']);
  return{points:+v.PTS,fga,tpa,fta,fgm,tpm,ftm,oreb,dreb,to:+v.TO,stl:+v.STL,ast:+v.A,pf:+v.PF}};
export function readRef(html){
  const main=html.slice(html.indexOf('id="box-score"')),teams=[];
  for(const m of main.matchAll(/<section class="panel" aria-label="([^"]*) (\d+)">([\s\S]*?)<\/table>/g)){ if(teams.length===2)break;
    const body=m[3],T={name:text(m[1]),caption:+m[2],players:[]};
    for(const r of body.split(/<tr[^>]*>/).slice(2)){const c=cells(r);if(c.length<15)continue;
      if(c[1].t==='Totals'){T.total=line(c);continue}
      if(c[0].t==='TM'){T.team=line(c);continue}
      T.players.push({no:c[0].t,name:text(c[1].raw.replace(/<span class="hide-on-large mobile-jersey-number">[^<]*<\/span>/,'')),start:c[2].t==='*',...line(c)})}
    teams.push(T)}
  const lineScore=main.slice(main.indexOf('Team Score By'),main.indexOf('</table>',main.indexOf('Team Score By'))).split(/<tr[^>]*>/).slice(2).map(r=>cells(r).map(c=>c.t)).filter(c=>c.length>3);
  const plays=[];let period=0;
  for(const t of main.matchAll(/<caption[^>]*>\s*Play By Play - ([^<]*)<\/caption>([\s\S]*?)<\/table>/g)){period++;
    for(const r of t[2].split('<tbody>')[1].split(/<tr[^>]*>/).slice(1)){const c=cells(r);if(c.length<9)continue;const side=c[1].t?0:c[5].t?1:null,w=c[8].t;
      const m=/^(.*?) by (.*?)((?:\([^)]*\))*)$/.exec(w);plays.push({period,clock:/^\d+:\d\d$/.test(c[0].t)?c[0].t:null,side,what:m?m[1].trim():w,who:m?m[2].trim():'',tag:m?.[3]??''})}}
  return{teams,lineScore,plays,periods:period,date:/<dt>Date<\/dt>\s*<dd>([^<]*)/.exec(main)?.[1]}}
const add=(o,k,n=1)=>{o[k]=(o[k]??0)+n};
// the eight totals (and more) counted from the raw lines of one side
export function countRaw(lines){const o={points:0,fga:0,tpa:0,fta:0,fgm:0,tpm:0,ftm:0,oreb:0,dreb:0,to:0,stl:0,ast:0};for(const p of lines){const[a,b]=p.what.split(' ');
  if(a==='GOOD'||a==='MISS'){const g=a==='GOOD';if(b==='FT'){add(o,'fta');if(g){add(o,'ftm');add(o,'points')}}else{add(o,'fga');if(b==='3PTR')add(o,'tpa');if(g){add(o,'fgm');add(o,'points',b==='3PTR'?3:2);if(b==='3PTR')add(o,'tpm')}}}
  else if(p.what==='REBOUND OFF')add(o,'oreb');else if(p.what==='REBOUND DEF')add(o,'dreb');else if(a==='TURNOVER')add(o,'to');else if(a==='STEAL')add(o,'stl');else if(a==='ASSIST')add(o,'ast')}return o}
export const EIGHT=['points','fga','tpa','fta','to','stl','oreb','dreb'];
const DIR=path.join(HERE,'heldout');
export const held=existsSync(DIR)?readdirSync(DIR).filter(f=>f.endsWith('.html')).sort().map((f,i)=>({title:'heldout '+(i+1),women:/womens/.test(f),html:readFileSync(path.join(DIR,f),'utf8')})):[];

// ---------- rule 3 (names) and the expected list of plays, by our own hand ----------
const flat=s=>s.toUpperCase().replace(/\s*,\s*/g,',').replace(/\s+/g,' ').trim();
const parts=n=>{let[a,b]=n.includes(',')?n.split(',').map(x=>x.trim()):(w=>[w.slice(1).join(' '),w[0]])(n.split(' '));return[flat(a??''),flat(b??'')]};
const bare=s=>s.replace(/[ ,]+(JR|SR|II|III|IV|V)\.?$/,'');
export const no=n=>n==null?n:String(n).startsWith('?')?'?':String(+n); // "01" and "1" are the same shirt
export function matchName(who,players){
  const ps=players.map(p=>{const[a,b]=parts(p.name);return{no:p.no,full:a+','+b,sur:bare(a),init:b[0]}}),w=flat(who),[a,b='']=w.split(','),sur=bare(a);
  for(const f of[p=>p.full===w,p=>w.length>=20&&p.full.slice(0,20).trim()===w.trim(),p=>b&&p.sur===sur&&p.init===b[0],p=>p.sur===sur]){const hit=ps.filter(f);if(hit.length===1)return no(hit[0].no);if(hit.length>1)return'?'}
  return'?'}
const KIND={LAYUP:'layup',DUNK:'dunk',JUMPER:'jumper',TIPIN:'tip','3PTR':'three'};
// every shot, free throw, live rebound, turnover and foul in page order, with assists and steals joined on; plus who is on court at each
export function expected(r,secsPer=r.periods>=4?600:1200,reg=r.periods>=4?4:2){
  const nm=(p,s=p.side)=>p.who==='TEAM'?null:matchName(p.who,r.teams[s].players),P=r.plays,out=[];let last=null,per=0;
  const mmss=t=>`${String(t/60).padStart(2,'0')}:00`;
  const five=()=>r.teams.map(T=>new Set(T.players.filter(p=>p.start).map(p=>no(p.no))));
  const sim=reset=>{let on=five(),pr=1,bad=0,off=0;const at=new Map();P.forEach((p,i)=>{if(p.period!==pr){pr=p.period;if(reset)on=five()}
    if(p.what==='SUB IN')on[p.side].add(nm(p));else if(p.what==='SUB OUT')on[p.side].delete(nm(p));
    else if(!/^(TIMEOUT|REBOUND DEADB)/.test(p.what)){if(on.some(s=>s.size!==5))bad++;const n=nm(p);if(n&&!on[p.side].has(n))off++;at.set(i,on.map(s=>[...s].sort().join('-')))}});return{bad,off,at}};
  const a=sim(false),b=sim(true),reset=b.bad+b.off<a.bad+a.off,L=reset?b:a;
  P.forEach((p,i)=>{if(p.period!==per){per=p.period;last=mmss(per>reg?300:secsPer)}if(p.clock)last=p.clock;
    const[x,y]=p.what.split(' '),e={side:p.side,period:p.period,clock:last,noClock:!p.clock,player:nm(p)};
    if((x==='GOOD'||x==='MISS')&&y==='FT'){const same=q=>q.what.endsWith(' FT')&&q.period===p.period&&q.clock===p.clock&&q.side===p.side&&q.who===p.who,g=P.map((q,j)=>same(q)?j:-1).filter(j=>j>=0);out.push({...e,type:'ft',made:x==='GOOD',n:g.indexOf(i)+1,of:g.length,on:L.at.get(i)})}
    else if(x==='GOOD'||x==='MISS'){const q=P[i+1];out.push({...e,type:'shot',kind:KIND[y],made:x==='GOOD',assist:x==='GOOD'&&q?.what==='ASSIST'&&q.side===p.side?nm(q):null,on:L.at.get(i)})}
    else if(p.what==='REBOUND OFF'||p.what==='REBOUND DEF')out.push({...e,type:'rebound',off:y==='OFF'});
    else if(x==='TURNOVER'){const s=[P[i+1],P[i-1]].find(q=>q?.what==='STEAL'&&q.side!==p.side);out.push({...e,type:'turnover',steal:s?nm(s):null,on:L.at.get(i)})}
    else if(x==='FOUL')out.push({...e,type:'foul'})});
  return{list:out,reset,clean:L.bad===0&&L.off===0,five:L.bad===0,dead:P.filter(p=>p.what==='REBOUND DEADB').length}}
// a reader's game in the same form
export function got(g,sides){const at=[new Set(g.starters[sides[0]].map(no)),new Set(g.starters[sides[1]].map(no))],out=[];
  for(const e of[...g.events].sort((a,b)=>a.seq-b.seq)){const side=sides.indexOf(e.team);
    if(e.type==='sub'){if(e.out!=null)at[side].delete(no(e.out));if(e.in!=null)at[side].add(no(e.in));continue}
    if(!['shot','ft','rebound','turnover','foul'].includes(e.type))continue;
    const b={side,period:e.period,clock:e.clock,noClock:e.noClock===true,player:no(e.player)??null,type:e.type},on=at.map(s=>[...s].sort().join('-'));
    if(e.type==='ft')Object.assign(b,{made:e.made,n:e.n,of:e.of,on});if(e.type==='shot')Object.assign(b,{kind:e.kind,made:e.made,assist:no(e.assist)??null,on});
    if(e.type==='rebound')b.off=e.off;if(e.type==='turnover')Object.assign(b,{steal:no(e.steal)??null,on});out.push(b)}
  return out}
export const noOn=l=>l.map(({on,...e})=>e);
export const blocks=g=>new Set((g?.problems??[]).flatMap(p=>p.blocks??[]));
