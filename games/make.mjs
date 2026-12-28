// Makes one invented season. Deterministic: same file every time. Run: node games/make.mjs
import {writeFileSync} from 'node:fs';
import {makePlay} from './play.mjs';
const US='EXC',names={EXC:'Example College',SMP:'Sample State',NOR:'Northfield Tech',LAK:'Lakeside',PIN:'Pinecrest',HAR:'Harbor College',MES:'Mesa Valley',RID:'Ridgeway',OAK:'Oakhurst',STN:'Stonebridge'};
const nos=['4','11','23','30','12','5','15','21','32'],last=['Adler','Boone','Castro','Dunn','Ellis','Frost','Grady','Holt','Ives'];
const teams=Object.fromEntries(Object.keys(names).map(c=>[c,{name:names[c],roster:nos.map((no,i)=>({no,name:`${c[0]}. ${last[i]}`}))}]));
const {play,count}=makePlay({US,nos});
const opps=['NOR','LAK','PIN','HAR','MES','RID','OAK','STN'],games=[];
opps.forEach((o,i)=>games.push(play('g'+(i+1),`2026-${i<3?'11':'12'}-${String([14,20,27,1,4,8,11,15][i]).padStart(2,'0')}`,i%2?o:US,i%2?US:o,410+i*17,i===7?{opp:{foul:.24}}:{})));
const keep=count();let g,seed=5000;
for(;;seed++){count(keep);g=play('g9','2026-12-18',US,'SMP',seed,{us:{to:.21,steal:.72,ast:.68},opp:{oreb:.42}});if(g.final.EXC!==71||g.final.SMP!==64)continue;
 const n=f=>g.events.filter(f).length,to=n(e=>e.type==='turnover'&&e.team===US),st=n(e=>e.type==='turnover'&&e.team===US&&e.steal),or=n(e=>e.type==='rebound'&&e.off&&e.team==='SMP');if(st>=10&&or>=12&&g.events.at(-1).period===2)break}
games.push(g);games.push(play('g10','2026-12-21','NOR',US,777,{us:{to:.13,steal:.45}}));
const season={version:1,note:'Invented. No real team, player or game.',us:US,teams,games,fixes:[],tonight:'g9',next:'g10'};
writeFileSync(new URL('./season.json',import.meta.url),JSON.stringify(season));
console.log('seed',seed,games.map(g=>`${g.id} ${g.home} ${g.final[g.home]}-${g.final[g.away]} ${g.away} ev${g.events.length}`).join('\n'));
