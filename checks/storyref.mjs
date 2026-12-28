// The checker's own count of "Where the points came from", written from engine/MEASURES.md only.
const ORDER=['rim','mid','three','ft'],WHERE={rim:'on layups',mid:'on other twos',three:'from three',ft:'at the free-throw line'};
const bin=e=>e.type==='ft'?'ft':e.type!=='shot'?null:e.kind==='three'?'three':['layup','dunk','tip'].includes(e.kind)?'rim':'mid';
export function sayStory(margin,diffs){
  const worst=()=>{let k=null;for(const o of ORDER)if(diffs[o]<0&&(k===null||diffs[o]<diffs[k]))k=o;return k&&`They outscored you by ${-diffs[k]} ${WHERE[k]}.`};
  const best=()=>{let k=null;for(const o of ORDER)if(diffs[o]>0&&(k===null||diffs[o]>diffs[k]))k=o;return k&&`You outscored them by ${diffs[k]} ${WHERE[k]}.`};
  const s=margin<0?[`You lost by ${-margin}.`,worst(),best()]:margin>0?[`You won by ${margin}.`,best(),worst()]:['The points are level.',worst()];
  return s.filter(Boolean).join(' ')}
export function story(g){
  const E=[...g.events].sort((a,b)=>a.seq-b.seq),side=(k,t)=>{const l=E.filter(e=>e.team===t&&bin(e)===k),m=l.filter(e=>e.made);return{made:m.length,tries:l.length,points:m.length*{rim:2,mid:2,three:3,ft:1}[k],ids:m.map(e=>e.id)}};
  const parts=ORDER.map(kind=>{const us=side(kind,g.us),them=side(kind,g.opp);return{kind,us,them,diff:us.points-them.points}}),margin=parts.reduce((a,p)=>a+p.diff,0);
  return{margin,parts,text:sayStory(margin,Object.fromEntries(parts.map(p=>[p.kind,p.diff])))}}
