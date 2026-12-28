import {load,claimsOf,IDS} from '../lib.mjs';
export async function snapshot(s){const {findClaims}=await load('claims'),{writeClaim,writeVerdict}=await load('words'),{pickFix,judge}=await load('verdict'),{compute}=await load('measures'),{cutPossessions}=await load('possessions'),{trace}=await load('trace');
  return s.games.map((g,i)=>{const r=findClaims(s,g.id),cs=claimsOf(r);return{id:g.id,claims:r,words:cs.map(c=>writeClaim(c,s)),traces:cs.map(c=>trace(writeClaim(c,s).body,c,s)),
    fixes:r.fixes.map(c=>{const f=pickFix(c,s,g.id,'Coach','2026-12-19T09:00:00Z'),later=s.games.slice(i+1).map(x=>x.id);return{f,verdicts:later.map((_,k)=>{const v=judge(f,s,later.slice(0,k+1));return{v,t:writeVerdict(v,f,s)}})}}),
    possessions:cutPossessions(g),measures:IDS.map(m=>['us','opp'].map(x=>compute(m,g,x)))}})}
