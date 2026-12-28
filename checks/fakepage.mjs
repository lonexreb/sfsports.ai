// Small invented pages in the shape of a Sidearm box score. Every name here is made up.
const esc=s=>s.replace(/&(?!#?\w+;)/g,'&amp;').replace(/'/g,'&#39;');
// A = away (first column), H = home. Players: "no Last,First" with * for a starter.
export const AWAY={code:'ALD',name:'Alder College',players:['01* Abel,Ana','02* Birk,Bea','03* Cole,Cia','04* Dorn,Dee','05* Eads,Eva','10 Frey,Fay','11 Gage,Gia']};
export const HOME={code:'BIR',name:'Birch State',players:['01* Hale, Hope','02* Ives, Ida','03* Jett, Joy','04* Kerr, Kay','05* Lund, Lia','12 Moss, May','13 Nash, Nia']};
const row=(no,name,gs,b,tag='td')=>`<tr>
  <${tag} class="hide-on-medium-down">${no}</${tag}>
  <td>${no?`<span class="hide-on-large mobile-jersey-number">${no}</span> `:''}${name}</td>
  <td class="text-center hide-on-medium-down">${gs}</td>
  <td class="text-center hide-on-small-down" data-label="MIN">20</td>
  ${[['FG',`${b.fgm}-${b.fga}`],['3PT',`${b.tpm}-${b.tpa}`],['FT',`${b.ftm}-${b.fta}`],['ORB-DRB',`${b.oreb}-${b.dreb}`],['REB',b.oreb+b.dreb],['PF',b.pf??0],['A',b.ast],['TO',b.to],['BLK',0],['STL',b.stl],['PTS',b.points]].map(([l,v])=>`<td class="text-center" data-label="${l}">${v}</td>`).join('\n  ')}
</tr>`;
const ZERO={points:0,fga:0,tpa:0,fta:0,fgm:0,tpm:0,ftm:0,oreb:0,dreb:0,to:0,stl:0,ast:0};
const boxTable=(T,b)=>`<table class="sidearm-table overall-stats full hide-caption highlight-hover highlight-column-hover" sortable-table="">
<caption class="hide">${esc(T.name)} ${b.final??b.points}</caption>
<thead><tr><th class="hide-on-medium-down text-left" scope="col">##</th><th scope="col" class="text-left">Player</th><th class="hide-on-medium-down" scope="col">GS</th>${['MIN','FG','3PT','FT','ORB-DRB','REB','PF','A','TO','BLK','STL','PTS'].map(h=>`<th class="text-center" scope="col">${h}</th>`).join('')}</tr></thead>
<tbody>
${T.players.map(p=>{const m=/^(\d+)(\*?) (.*)$/s.exec(p);return row(m[1],T.rawNames?m[3]:esc(m[3]),m[2],ZERO)}).join('\n')}
${row('TM','TEAM','',ZERO)}
</tbody>
<tfoot>${row('','Totals','-',b)}</tfoot></table>`;
const play=(clock,side,what,score)=>`<tr>
  <td>${clock}</td>
  <td class="text-right hide-on-medium-down" style="width:40%">${side==='A'?what:''}</td>
  <td class="text-center text-bold hide-on-medium-down">${score?score[0]:''} </td>
  <td class="text-center hide-on-medium-down play team">
  </td>
  <td class="text-center text-bold hide-on-medium-down">${score?score[1]:''} </td>
  <td class="hide-on-medium-down" style="width:40%">${side==='H'?what:''}</td>
  <td class="hide-on-large text-bold">${score?`<span class='hide-on-small-down'>ALD</span> ${score.join('-')}`:''}</td>
  <td class="hide-on-large play team"></td>
  <td class="hide-on-large">${what}</td>
</tr>`;
// periods: arrays of "19:40 A MISS JUMPER ABEL,ANA" or "-- H ASSIST IVES,IDA"; the last word(s) after the known action are the name.
const ACT=/^(GOOD|MISS) (LAYUP|DUNK|JUMPER|TIPIN|3PTR|FT)|^REBOUND (OFF|DEF|DEADB)|^SUB (IN|OUT)|^TIMEOUT (30SEC|MEDIA|TEAM)|^FOUL TECH|^FOUL|^TURNOVER|^STEAL|^ASSIST|^BLOCK/;
// boxes: {A:{...},H:{...}} worked out by hand in the test. final only when it should differ from points.
export function fakePage({women=false,away=AWAY,home=HOME,periods,boxes,date='01/03/26',cut=0}){
  const b=[{...ZERO,...boxes.A},{...ZERO,...boxes.H}],reg=women?4:2,cap=i=>i>=reg?(periods.length>reg+1?`OT ${i-reg+1}`:'OT'):['1st','2nd','3rd','4th'][i]+(women?'':' Half'),sc=[0,0];
  const by=periods.map(l=>{const s=[...sc];for(const x of l){const[,side,g,k]=/^\S+ ([AH]) (GOOD) (\w+)/.exec(x)??[];if(g)sc[side==='A'?0:1]+=k==='FT'?1:k==='3PTR'?3:2}return[sc[0]-s[0],sc[1]-s[1]]});
  sc[0]=sc[1]=0;const G=women?"Women's":"Men's";
  const T=[away,home],finals=b.map(x=>x.final??x.points);
  return`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><link rel="canonical" href="https://birch.example/sports/x/boxscore/1"><script type="application/ld+json">[]</script><title>
${G} Basketball vs ${esc(away.name)} on 1/3/2026 - Box Score - ${esc(home.name)}
</title><script>window.dataLayer=[];var t="<table><caption>Play By Play - none</caption></table>";</script></head><body>
<header><nav><ul><li><a href="#">Schedule</a></li><li><a href="#">Roster</a></li></ul></nav></header>
<main class="main-content-placeholder" id="main-content"><article class="box-score ${women?'w':'m'}bball sidearm-responsive ">
<h2 class="hide">${esc(home.name)} (${finals[1]}, 1-0) vs ${esc(away.name)} (${finals[0]}, 0-1)</h2>
<section id="box-score"><header class="panel"><h3 class="hide">Box Score</h3>
<table class="sidearm-table"><caption>Team Score By Half</caption><thead><tr><th scope="col">Team</th>${periods.map((_,i)=>`<th scope="col" class="text-no-wrap">${i>=reg?'OT':i+1}</th>`).join('')}<th scope="col"><span class="hide-on-small-down">Total</span><span class="hide-on-medium">F</span></th><th class="hide-on-small-down" scope="col">Records</th></tr></thead><tbody>
${T.map((t,i)=>`<tr><td>${finals[i]>finals[1-i]?'<span class="boxscore-winner"><span class="sr-only">Winner</span></span> ':''}<span class="hide-on-medium">${t.code}</span> <span class="hide-on-small-down">${esc(t.name)}</span></td>${by.map(x=>`<td>${x[i]}</td>`).join('')}<td>${finals[i]}</td><td class="hide-on-small-down">1-0, 0-0 Tree</td></tr>`).join('\n')}
</tbody></table>
<aside class="game-details"><h4 class="hide">Game Details</h4><dl><dt>Date</dt><dd>${date}</dd><dt>Time</dt><dd>4 p.m.</dd><dt>Attendance</dt><dd>71</dd></dl></aside></header>
${T.map((t,i)=>`<section class="panel" aria-label="${esc(t.name)} ${finals[i]}"><h3 class="sub-heading">${esc(t.name)} ${finals[i]}</h3>${boxTable(t,b[i])}
<table class="sidearm-table overall-stats full hide-caption highlight-hover"><thead><tr><th scope="col">Team Summary</th><th>FG</th><th>3PT</th><th>FT</th></tr></thead><tbody><tr><td rowspan="2">1st</td><td data-label="FGM-FGA">1-1</td><td data-label="3FGM-3FGA">0-0</td><td data-label="FTM-FTA">0-0</td></tr></tbody></table>
<table class="sidearm-table summary-footer" role="presentation"><tbody><tr><td>Technical Fouls: none</td><td>Second Chance Points: 0</td></tr></tbody></table></section>`).join('\n')}</section>
<section id="1-box">${T.map((t,i)=>boxTable(t,{...ZERO,points:by[0][i]})).join('\n')}</section>
<section id="play-by-play">
${periods.slice(0,periods.length-cut).map((l,i)=>`<div id="period-${i+1}" class="panel"><table class="sidearm-table play-by-play"><caption class="hide">Play By Play - ${cap(i)}</caption>
<thead><tr><th scope="col"><span class="hide">Time Remaining</span></th><th class="hide-on-medium-down text-center" scope="col">${away.code}</th><th class="text-hide" scope="col">Away Team Score</th><th class="text-hide" scope="col">Play Team Indicator</th><th class="text-hide" scope="col">Home Team Score</th><th class="hide-on-medium-down text-center" scope="col">${home.code}</th><th aria-hidden="true" class="hide-on-large text-hide" scope="col">Game Score</th><th aria-hidden="true" class="hide-on-large"><span class="hide">Team Indicator</span></th><th aria-hidden="true" class="hide-on-large text-hide">Play</th></tr></thead><tbody>
${l.map(x=>{const[,c,s,rest]=/^(\S+) ([AH]) (.*)$/s.exec(x),a=ACT.exec(rest)[0],who=rest.slice(a.length).trim(),g=a.startsWith('GOOD');if(g)sc[s==='A'?0:1]+=a.endsWith('FT')?1:a.endsWith('3PTR')?3:2;
  return play(c,s,`${a}${/^(FOUL|TURNOVER)$/.test(a)?' ':''} by ${esc(who)}${/LAYUP|TIPIN|DUNK/.test(a)?'(in the paint)':''}`,g?[...sc]:null)}).join('\n')}
</tbody></table></div>`).join('\n')}
</section>
<section id="play-analysis"><table class="sidearm-table"><caption data-short-caption="PTS Off TOS">Points Off Turnovers</caption><thead><tr><th>Team</th><th>Total</th></tr></thead><tbody><tr><td>${away.code}</td><td>0</td></tr></tbody></table></section>
</article></main><footer>Invented page</footer></body></html>`}
