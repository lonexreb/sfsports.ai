// Plays one invented game, possession by possession. Shared by make.mjs (the sample season) and league.mjs (the app's teams).
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const base={to:.17,steal:.52,oreb:.27,three:.36,layup:.52,foul:.13,p:{layup:.57,jumper:.37,three:.33},ft:.71,ast:.55};
export function makePlay({US,nos,base:mine={},periods=2,minutes=20,format,...opts}){
  let eid=opts.first??0;
  function play(id,date,home,away,seed,mod={}){const R=rng(seed),pick=a=>a[Math.floor(R()*a.length)];const opp=home===US?away:home;
 const P={[US]:{...base,...mine,...mod.us},[opp]:{...base,...mine,...mod.opp}};const ev=[],on={},starters={};for(const c of[home,away]){on[c]=nos.slice(0,5);starters[c]=on[c].slice()}
 const score={[home]:0,[away]:0};let per,left;const ck=()=>`${String(Math.floor(left/60)).padStart(2,'0')}:${String(left%60).padStart(2,'0')}`;
 const add=(team,type,player,x={})=>{const e={id:'e'+String(++eid).padStart(5,'0'),seq:ev.length+1,period:per,clock:ck(),team,type,player,...x};ev.push(e);return e};
 const other=t=>t===home?away:home;
 const loc=k=>{const a=(R()-.5)*Math.PI*.9,d=k==='three'?22.6+R()*2:k==='jumper'?8+R()*11:1+R()*3;return{x:+(Math.sin(a)*d).toFixed(1),y:+(Math.cos(a)*d).toFixed(1)}};
 const fts=(t,p,of)=>{let m;for(let n=1;n<=of;n++){m=R()<P[t].ft;add(t,'ft',p,{made:m,n,of});if(m)score[t]++}return m};
 const reb=t=>{const off=R()<P[t].oreb,c=off?t:other(t);add(c,'rebound',R()<.1?null:pick(on[c]),{off});return off};
 function half(p,len,first){per=p;left=len;add(null,'start',null);let t=first;
  while(left>0){let use=R()<.17?3+Math.floor(R()*6):11+Math.floor(R()*18);let go=true;
   while(go){if(use>=left){left=0;go=false;break}left-=use;const q=P[t];
    if(R()<q.to){add(t,'turnover',pick(on[t]),{steal:R()<q.steal?pick(on[other(t)]):null});go=false}
    else if(R()<q.foul){const d=other(t);add(d,'foul',pick(on[d]));if(!fts(t,pick(on[t]),2)&&reb(t))use=2+Math.floor(R()*12);else go=false}
    else{const k=R()<q.three?'three':R()<q.layup?(R()<.06?'dunk':'layup'):'jumper';const s=R()<.3?on[t][k==='three'?1:2]:pick(on[t]);const made=R()<(q.p[k]??q.p.layup);
     let a=null;if(made&&R()<q.ast){const c=on[t].filter(n=>n!==s);a=R()<.5&&c.includes('4')?'4':pick(c)}
     add(t,'shot',s,{kind:k,made,assist:a,loc:loc(k)});
     if(made){score[t]+=k==='three'?3:2;if(R()<.05){const d=other(t);add(d,'foul',pick(on[d]));if(!fts(t,s,1)&&reb(t)){use=2+Math.floor(R()*12);continue}}go=false}
     else if(reb(t))use=2+Math.floor(R()*12);else go=false}
    if(!go&&R()<.12&&left>0){const c=pick([home,away]),bench=nos.filter(n=>!on[c].includes(n)),i=Math.floor(R()*5),n=pick(bench);add(c,'sub',null,{in:n,out:on[c][i]});on[c][i]=n}}
   t=other(t)}
  left=0;add(null,'end',null)}
 const f=R()<.5?home:away;for(let p=1;p<=periods;p++)half(p,minutes*60,p%2?f:other(f));for(let p=periods+1;score[home]===score[away];p++)half(p,300,R()<.5?home:away);
 let film=95+Math.floor(R()*60),lp=1,lc=minutes*60;const links=[];
 for(const e of ev){const c=+e.clock.slice(0,2)*60+ +e.clock.slice(3);if(e.period!==lp){film+=lc+(lp===periods/2?780:60);lp=e.period;lc=e.period>periods?300:minutes*60}
  if(c<lc){film+=(lc-c)+(R()<.25?20+Math.floor(R()*25):0);lc=c}
  if(['shot','ft','rebound','turnover','foul'].includes(e.type)){const r=R();links.push({eventId:e.id,start:Math.max(0,film-7),end:film+3,status:r<.955?'strong':r<.985?'weak':'not_found',by:'rule'})}}
 return{id,...(format?{format}:{}),date,home,away,us:US,opp,final:score,starters,events:ev,links}}
  return{play,count:n=>n===undefined?eid:eid=n};
}
