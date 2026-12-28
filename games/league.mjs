// Makes the app's three invented teams, each with its own season. Deterministic. Run: node games/league.mjs
import {writeFileSync} from 'node:fs';
import {makePlay} from './play.mjs';
const nos=['4','11','23','30','12','5','15','21','32'],last=['Adler','Boone','Castro','Dunn','Ellis','Frost','Grady','Holt','Ives'];
const name={EXC:'Example College',SMP:'Sample State',NOR:'Northfield Tech',LAK:'Lakeside',PIN:'Pinecrest',HAR:'Harbor College',MES:'Mesa Valley',RID:'Ridgeway',OAK:'Oakhurst',STN:'Stonebridge'};
const day=(from,n)=>new Date(Date.parse(from+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
// mods: what is different from the usual in one game (by its place in the season, from 0)
function team({id,us,squad,start,seed,count,today,base,women,mods}){
 const opps=Object.keys(name).filter(c=>c!==us),format=women?{periods:4,minutes:10,overtime:5}:undefined;
 const {play}=makePlay({US:us,nos,base,format,...(women?{periods:4,minutes:10}:{})}),games=[];let on=0;
 for(let i=0;i<count;i++){const o=opps[i%opps.length],home=i%2?o:us,away=i%2?us:o;on+=i?(i%3?3:5):0;games.push(play('g'+(i+1),day(start,on),home,away,seed+i*17,mods[i]||mods.after?.(i)||{}))}
 return{version:2,id,squad,today,us,teams:Object.fromEntries(Object.keys(name).map(c=>[c,{name:name[c],roster:nos.map((no,i)=>({no,name:`${c[0]}. ${last[i]}`}))}])),games,fixes:[]}}
const league=[
 team({id:'exc-m',us:'EXC',squad:"Men's basketball",start:'2026-11-07',seed:931,count:18,today:10,mods:{9:{us:{to:.27,steal:.75},opp:{oreb:.4}},after:i=>i>9?{us:{to:.12,steal:.4}}:null}}),
 team({id:'smp-w',us:'SMP',squad:"Women's basketball",start:'2026-11-06',seed:2222,count:17,today:9,women:true,base:{to:.19,steal:.55,oreb:.3,three:.3,foul:.14,p:{layup:.52,jumper:.35,three:.31}},mods:{8:{us:{oreb:.12},opp:{oreb:.48}},after:i=>i>8?{opp:{oreb:.29}}:null}}),
 team({id:'lak-m',us:'LAK',squad:"Men's basketball",start:'2026-11-08',seed:3335,count:16,today:8,mods:{7:{opp:{foul:.25}},after:i=>i>7?{opp:{foul:.15}}:null}}),
];
writeFileSync(new URL('./league.json',import.meta.url),JSON.stringify(league));
for(const t of league){const w=t.games.filter(g=>g.final[t.us]>g.final[g.opp]).length;console.log(t.id,t.games.length,'games',w,'won',t.games.map(g=>g.final[t.us]+'-'+g.final[g.opp]).join(' '))}
