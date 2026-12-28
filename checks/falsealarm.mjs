// Luck-only games: every possession of every game (tonight too) is drawn from one common pool and time-to-first-action is dealt at random,
// so nothing about tonight, and nothing about quick shots, is real. Any claim is a false alarm.
// Run: node falsealarm.mjs [N=1000]   exit 0 = pass, 1 = too many pattern alarms or too many games with a "clear" fix (limit 10% each), 2 = too slow or crashed
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';import {availableParallelism} from 'node:os';import {fileURLToPath} from 'node:url';
import {load,luckSeason} from './lib.mjs';
if(isMainThread){
  const N=Math.max(1000,+process.argv[2]||1000),W=Math.min(8,availableParallelism()),t0=Date.now(),tot={n:0,pat:0,clear:0,noMark:0,ton:0,tonN:0,any:0,good:0,by:{}};let left=W;
  const kill=setTimeout(()=>{console.error(`FAIL: over 3 minutes, ${tot.n} of ${N} games done`);process.exit(2)},178000);
  for(let w=0;w<W;w++){const k=new Worker(fileURLToPath(import.meta.url),{workerData:{w,W,N}});k.on('error',e=>{console.error('FAIL',e);process.exit(2)});
    k.on('message',m=>{for(const x in m)if(x!=='by')tot[x]+=m[x];for(const x in m.by)tot.by[x]=(tot.by[x]||0)+m.by[x]});
    k.on('exit',c=>{if(c){process.exit(2)}if(--left)return;clearTimeout(kill);const p=x=>(100*x/tot.n).toFixed(1)+'%',okP=tot.pat/tot.n<=.10,okC=tot.clear/tot.n<=.10&&!tot.noMark,ok=okP&&okC;
      console.log(`luck-only games: ${tot.n}, ${((Date.now()-t0)/1000).toFixed(0)} s`);console.log(`any PATTERN claim: ${p(tot.pat)} (limit 10%) ${okP?'PASS':'FAIL'}`);console.log(`any CLEAR fix:     ${p(tot.clear)} (limit 10%) ${okC?'PASS':'FAIL'}${tot.noMark?`, ${tot.noMark} games had a tonight fix with no clear/maybe mark`:''}`);
      console.log(`any TONIGHT fix:   ${p(tot.ton)} (reported only), average ${(tot.tonN/tot.n).toFixed(2)} per game`);console.log(`any fix at all:    ${p(tot.any)};  any good claim: ${p(tot.good)}`);console.log('by measure:',Object.entries(tot.by).sort().map(([k,v])=>k+' '+p(v)).join(', '));process.exit(ok?0:1)})}
}else{const{w,W,N}=workerData,{findClaims}=await load('claims');let m={n:0,pat:0,clear:0,noMark:0,ton:0,tonN:0,any:0,good:0,by:{}};
  for(let i=w;i<N;i+=W){const s=luckSeason(100000+i*7),r=findClaims(s,s.tonight),all=[...r.fixes,...(r.good?[r.good]:[])],t=r.fixes.filter(c=>c.kind==='tonight').length;
    m.n++;m.pat+=all.some(c=>c.kind==='pattern')?1:0;m.clear+=r.fixes.some(c=>c.standsOut==='clear')?1:0;m.noMark+=r.fixes.some(c=>c.kind==='tonight'&&!['clear','maybe'].includes(c.standsOut))?1:0;m.ton+=t?1:0;m.tonN+=t;m.any+=r.fixes.length?1:0;m.good+=r.good?1:0;for(const c of r.fixes)m.by[c.measure]=(m.by[c.measure]||0)+1;
    if(m.n>=25){parentPort.postMessage(m);m={n:0,pat:0,clear:0,noMark:0,ton:0,tonN:0,any:0,good:0,by:{}}}}
  parentPort.postMessage(m)}
