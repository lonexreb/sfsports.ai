// Tolerant readers: SHAPES.md does not fix the shape of `parts`, so accept object or array, {num,den} or {points,possessions} or {made,tried}.
export const list=p=>Array.isArray(p)?p.map(x=>[String(x.id??x.key??x.name??x.kind??x.pair??x.players??x.lineup),x]):Object.entries(p??{});
const get=(x,ks)=>{for(const k of ks)if(typeof x?.[k]==='number')return x[k]};
export const nd=x=>[get(x,['num','points','made']),get(x,['den','possessions','tried','fga','attempts'])];
export const find=(p,re)=>list(p).find(([k])=>re.test(k))?.[1];
export const count=x=>typeof x==='number'?x:get(x,['num','count','n','made']);
export const nos=k=>k.match(/\d+/g).sort().join(',');
export function check(assert,id,parts,want,msg=''){ // want in fixtures form
  if(id==='M05')for(const[k,re]of[['layup',/layup/i],['other',/other|two|jumper/i],['three',/three/i]])assert.deepEqual(nd(find(parts,re)),want[k],msg+' '+k);
  if(id==='M13')for(const[k,re]of[['quick',/^quick/i],['slow',/slow|not/i]])assert.deepEqual(nd(find(parts,re)),want[k],msg+' '+k);
  if(id==='M14')assert.deepEqual(Object.fromEntries(list(parts).map(([k,v])=>[k,count(v)]).sort()),Object.fromEntries(Object.entries(want).sort()),msg);
  if(id==='M15'){const f=l=>Object.fromEntries(l.filter(([,v])=>v.some(Boolean)).sort());
    assert.deepEqual(f(list(parts).map(([k,v])=>[nos(k),[v.for??v.pointsFor,v.against??v.pointsAgainst,v.possessions??v.den]])),f(Object.entries(want).map(([k,v])=>[nos(k),v])),msg)}}
export const wantFrom=(id,p)=>id==='M05'||id==='M13'?Object.fromEntries(Object.entries(p).map(([k,v])=>[k,[v.num,v.den]])):id==='M15'?Object.fromEntries(Object.entries(p).map(([k,v])=>[k,[v.for,v.against,v.possessions]])):p;
