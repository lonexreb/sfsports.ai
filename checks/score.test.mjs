// "Where the points came from". A = us, B = opponent; every small game is worked out by hand.
import test from 'node:test';import assert from 'node:assert/strict';import {existsSync} from 'node:fs';import path from 'node:path';
import {REPO,load,season,game,clone,freeze,IDS} from './lib.mjs';import {story} from './storyref.mjs';
const {scoreStory}=existsSync(path.join(REPO,'engine/score.mjs'))?await load('score'):{scoreStory(){throw new Error('engine/score.mjs is not built yet')}};
const {applyCorrections}=await load('corrections');
const KINDS=['rim','mid','three','ft'];
// lines get clocks 19:50, 19:40 ...; line 1 is the start mark, so the first play has id <game>-2
const G=(id,plays,final,x)=>game(id,['20:00 start',...plays.map((p,i)=>`${String(19-((i+1)*10-1)/60|0).padStart(2,'0')}:${String(59-((i+1)*10-1)%60).padStart(2,'0')} ${p}`),'00:00 end'],final,x);
// a part by hand: [us made, tries, points, [plays], them made, tries, points, [plays], diff]
const hand=(id,rows)=>rows.map(([a,b,c,d,e,f,h,i,diff],k)=>({kind:KINDS[k],us:{made:a,tries:b,points:c,ids:d.map(n=>`${id}-${n}`)},them:{made:e,tries:f,points:h,ids:i.map(n=>`${id}-${n}`)},diff}));
const check=(g,margin,rows,text,id=g.id)=>{const r=scoreStory(g);assert.equal(r.text,text);assert.equal(r.margin,margin);assert.deepEqual(r.parts,hand(id,rows))};
const none=[0,0,0,[],0,0,0,[],0];
/* WIN 13-8. rim: ours 2, 3, 15 made of 4 (the tip missed) = 6, theirs one tip = 2. mid 2-0. three 3-6. ft 2-0. */
const WIN=()=>G('W',['A 4 layup+','A 5 dunk+','B 1 tip+','A 5 tip-','A 11 three+','B 2 three+','B 2 three+','B 2 three-','A 23 jumper+','B 3 jumper-','A 4 ft+ 1/2','A 4 ft+ 2/2','B 1 ft- 1/1','A 30 layup+'],[13,8]);
const WINROWS=[[3,4,6,[2,3,15],1,1,2,[4],4],[1,1,2,[10],0,1,0,[],2],[1,1,3,[6],2,3,6,[7,8],-3],[2,2,2,[12,13],0,1,0,[],2]],WINTEXT='You won by 5. You outscored them by 4 on layups. They outscored you by 3 from three.';
test('win: tips and dunks are at the rim, the misses count as tries, best part first',()=>check(WIN(),5,WINROWS,WINTEXT));
/* LOSS 7-12. rim 0-4, mid 4-2, three 3-3, ft 0-3. */
test('loss: worst part first, then the best',()=>check(G('L',['B 1 layup+','A 4 layup-','B 2 dunk+','A 11 jumper+','A 11 jumper+','B 3 jumper+','A 5 three+','B 4 three+','B 1 ft+ 1/2','B 1 ft+ 2/2','B 2 ft+ 1/2','B 2 ft- 2/2'],[7,12]),-5,
  [[0,1,0,[],2,2,4,[2,4],-4],[2,2,4,[5,6],1,1,2,[7],2],[1,1,3,[8],1,1,3,[9],0],[0,0,0,[],3,4,3,[10,11,12],-3]],'You lost by 5. They outscored you by 4 on layups. You outscored them by 2 on other twos.'));
test('level: only the most negative part is named',()=>check(G('E',['A 4 three+','B 1 layup+','B 1 ft+ 1/1'],[3,3]),0,[[0,0,0,[],1,1,2,[3],-2],none,[1,1,3,[2],0,0,0,[],3],[0,0,0,[],1,1,1,[4],-1]],'The points are level. They outscored you by 2 on layups.'));
test('level in every part, and a game with no shots at all: one sentence',()=>{check(G('E2',['A 4 layup+','B 1 dunk+','A 5 jumper-'],[2,2]),0,[[1,1,2,[2],1,1,2,[3],0],[0,1,0,[],0,0,0,[],0],none,none],'The points are level.');check(G('E3',['A 4 to'],[0,0]),0,[none,none,none,none],'The points are level.')});
test('one-sided: a sentence with nothing to say is left out',()=>{check(G('O',['A 4 dunk+','B 1 three-','A 5 three+','B 2 to s4','A 5 ft+ 1/1'],[6,0]),6,[[1,1,2,[2],0,0,0,[],2],none,[1,1,3,[4],0,1,0,[],3],[1,1,1,[6],0,0,0,[],1]],'You won by 6. You outscored them by 3 from three.');
  check(G('O2',['B 1 ft+ 1/2','B 1 ft- 2/2'],[0,1]),-1,[none,none,none,[0,0,0,[],1,2,1,[2],-1]],'You lost by 1. They outscored you by 1 at the free-throw line.')});
test('ties go to the earlier part, for the best and for the worst',()=>{const T=(id,p)=>scoreStory(G(id,p,[0,0])).text; // final is not used
  assert.equal(T('T1',['A 4 ft+ 1/2','A 4 ft+ 2/2','A 5 jumper+','B 1 three+']),'You won by 1. You outscored them by 2 on other twos. They outscored you by 3 from three.');
  assert.equal(T('T2',['B 1 jumper+','B 1 tip+','A 4 ft+ 1/1']),'You lost by 3. They outscored you by 2 on layups. You outscored them by 1 at the free-throw line.');
  assert.equal(T('T3',['B 1 ft+ 1/3','B 1 ft+ 2/3','B 1 ft+ 3/3','B 2 three+','A 5 jumper+']),'You lost by 4. They outscored you by 3 from three. You outscored them by 2 on other twos.');
  assert.equal(T('T4',['B 1 jumper+','B 1 layup+','A 4 three+','A 4 ft+ 1/1']),'The points are level. They outscored you by 2 on layups.');
  assert.equal(T('T5',['A 4 ft+ 1/3','A 4 ft+ 2/3','A 4 ft+ 3/3','A 5 three+','B 2 jumper+','B 3 dunk+']),'You won by 2. You outscored them by 3 from three. They outscored you by 2 on layups.')});
test('it is about "us" even when we are the away team, and the list follows seq, not the place in the file',()=>{const g=WIN();g.home='BBB';g.away='AAA';g.events.reverse();check(g,5,WINROWS,WINTEXT);
  const o=WIN();o.us='BBB';o.opp='AAA';const r=scoreStory(o);assert.equal(r.margin,-5);assert.equal(r.text,'You lost by 5. They outscored you by 4 on layups. You outscored them by 3 from three.');assert.deepEqual(r.parts.map(p=>[p.kind,p.us.ids,p.them.ids,p.diff]),hand('W',WINROWS).map(p=>[p.kind,p.them.ids,p.us.ids,p.diff||0]).map(([k,a,b,d])=>[k,a,b,d&&-d]))});
const C=(n,field,to,status='accepted')=>({id:`c${n}${field}`,eventId:'W-'+n,field,from:null,to,by:'coach',status});
const row=(i,r)=>WINROWS.map((x,k)=>k===i?r:x);
test('accepted corrections move it: a three that missed, a three that was a two, a basket taken out, and a win that becomes a loss',()=>{const fix=(...c)=>applyCorrections(WIN(),c);
  check(fix(C(6,'made',false)),2,row(2,[0,1,0,[],2,3,6,[7,8],-6]),'You won by 2. You outscored them by 4 on layups. They outscored you by 6 from three.');
  check(fix(C(6,'kind','jumper')),4,[WINROWS[0],[2,2,4,[6,10],0,1,0,[],4],[0,0,0,[],2,3,6,[7,8],-6],WINROWS[3]],'You won by 4. You outscored them by 4 on layups. They outscored you by 6 from three.');
  check(fix(C(15,'deleted',true)),3,row(0,[2,3,4,[2,3],1,1,2,[4],2]),'You won by 3. You outscored them by 2 on layups. They outscored you by 3 from three.');
  check(fix(C(6,'made',false),C(9,'made',true)),-1,row(2,[0,1,0,[],3,3,9,[7,8,9],-9]),'You lost by 1. They outscored you by 9 from three. You outscored them by 4 on layups.')});
test('questioned and rejected corrections change nothing',()=>{for(const s of['questioned','rejected'])check(applyCorrections(WIN(),[C(6,'made',false,s),C(15,'deleted',true,s)]),5,WINROWS,WINTEXT)});
test('the margin comes from the plays, not from final',()=>{const g=WIN();g.final={AAA:1,BBB:99};check(g,5,WINROWS,WINTEXT)});
test('null when M01, M16 or M05 is blocked; any other block changes nothing',()=>{const P=blocks=>({code:'x',text:'The page does not add up.',blocks});
  for(const m of['M01','M16','M05']){assert.equal(scoreStory({...WIN(),problems:[P([m])]}),null,m);assert.equal(scoreStory({...WIN(),problems:[P(['M15']),P(['M02',m])]}),null,m+' in the second problem')}
  assert.equal(scoreStory({...WIN(),problems:[P(IDS)]}),null);assert.equal(scoreStory(applyCorrections({...WIN(),problems:[P(['M05'])]},[C(6,'made',false)])),null,'still blocked after a correction');
  check({...WIN(),problems:[]},5,WINROWS,WINTEXT);check({...WIN(),problems:[P(IDS.filter(m=>!['M01','M16','M05'].includes(m)))]},5,WINROWS,WINTEXT)});
test('the game is not changed, and twice gives the same',()=>{const g=freeze(WIN()),was=JSON.stringify(g),a=scoreStory(g),b=scoreStory(g);assert.equal(JSON.stringify(g),was);assert.deepEqual(a,b);a.parts[0].us.ids.push('x');a.parts.pop();assert.deepEqual(scoreStory(g),b,'answers do not share their lists')});
const S=season();assert.equal(S.games.length,10);
for(const g of S.games)test(`season ${g.id}: recounted, both ways round`,()=>{const f=freeze(clone(g)),r=scoreStory(f),w=story(g);assert.deepEqual({margin:r.margin,parts:r.parts,text:r.text},w);assert.equal(r.parts.reduce((a,p)=>a+p.diff,0),r.margin);assert.equal(r.margin,g.final[g.us]-g.final[g.opp]);
  for(const[k,c]of[['us',g.us],['them',g.opp]])assert.equal(r.parts.reduce((a,p)=>a+p[k].points,0),g.final[c],k+' points');
  const o={...clone(g),us:g.opp,opp:g.us};assert.deepEqual(scoreStory(o),story(o))});
