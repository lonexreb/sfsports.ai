// Jersey numbers printed with a leading zero. Every name is invented. The shared helpers treat "05" and "5" as one shirt, so this file reads the raw strings.
import test from 'node:test';import assert from 'node:assert/strict';import {existsSync} from 'node:fs';import {pathToFileURL} from 'node:url';import path from 'node:path';
import {REPO,load} from './lib.mjs';import {fakePage,AWAY,HOME} from './fakepage.mjs';
const FILE=path.join(REPO,'readers/sidearm.mjs');
const {readSidearm}=existsSync(FILE)?await import(pathToFileURL(FILE).href):{readSidearm(){throw new Error('readers/sidearm.mjs is not built yet')}};
const {compute}=await load('measures');
const read=(o,us)=>{const r=readSidearm(fakePage(o),{url:'https://birch.example/boxscore/2',us});assert.equal(r.report.ok,true,JSON.stringify(r.report.problems));return r};
// Away: 05 and 03 and 09 lose the zero, 0 and 00 are two different players. Home: 5 and 05 clash and stay; 04 and 08 on the same team still lose theirs.
const A={...AWAY,players:['05* Abel,Ana','03* Birk,Bea','0* Cole,Cia','00* Dorn,Dee','21* Eads,Eva','09 Frey,Fay','10 Gage,Gia']},H={...HOME,players:['5* Hale, Hope','05* Ives, Ida','04* Jett, Joy','40* Kerr, Kay','15* Lund, Lia','12 Moss, May','08 Nash, Nia']};
const PAGE={away:A,home:H,periods:[['19:40 A GOOD LAYUP ABEL,ANA','-- A ASSIST COLE,CIA','19:20 H TURNOVER IVES,IDA','19:20 A STEAL BIRK,BEA','19:00 A GOOD JUMPER DORN,DEE','18:50 A SUB OUT ABEL,ANA','18:50 A SUB IN FREY,FAY','18:30 A MISS 3PTR FREY,FAY','-- H REBOUND DEF JETT,JOY',
  '18:10 H GOOD LAYUP HALE,HOPE','-- H ASSIST IVES,IDA','18:00 H SUB OUT JETT,JOY','18:00 H SUB IN NASH,NIA','17:50 A TURNOVER DORN,DEE','17:50 H STEAL NASH,NIA','17:40 H FOUL IVES,IDA','17:40 A GOOD FT FREY,FAY'],[]],
  boxes:{A:{points:5,fga:3,fgm:2,tpa:1,fta:1,ftm:1,to:1,stl:1,ast:1},H:{points:2,fga:1,fgm:1,dreb:1,to:1,stl:1,ast:1,pf:1}}};
const list=g=>g.events.filter(e=>e.team).map(e=>[e.team===g.away?'A':'H',e.type,...(e.type==='sub'?[e.in,e.out]:[e.player,e.assist??e.steal??null])]);
test('"05" becomes "5" in the roster, the starters and every event; "0" and "00" stay; two players who would share a number keep both as printed',()=>{for(const us of['away','home']){const{game:g,teams}=read(PAGE,us);
  assert.deepEqual(teams[g.away].roster.map(p=>p.no),['5','3','0','00','21','9','10']);assert.deepEqual(teams[g.home].roster.map(p=>p.no),['5','05','4','40','15','12','8']);
  assert.match(teams[g.home].roster.find(p=>p.no==='05').name,/Ives/);assert.match(teams[g.home].roster.find(p=>p.no==='5').name,/Hale/);
  assert.deepEqual([...g.starters[g.away]].sort(),['0','00','21','3','5']);assert.deepEqual([...g.starters[g.home]].sort(),['05','15','4','40','5']);
  assert.deepEqual(list(g),[['A','shot','5','0'],['H','turnover','05','3'],['A','shot','00',null],['A','sub','9','5'],['A','shot','9',null],['H','rebound','4',null],['H','shot','5','05'],['H','sub','8','4'],['A','turnover','00','8'],['H','foul','05',null],['A','ft','9',null]])}});
test('the measures see the same numbers: assist pairs and five in every lineup',()=>{const{game:g}=read(PAGE,'home'),pairs=s=>compute('M14',g,s).parts;assert.deepEqual(pairs('us'),{'05>5':1});assert.deepEqual(pairs('opp'),{'0>5':1});
  const k=Object.keys(compute('M15',g).parts);assert.ok(k.length);for(const x of k)assert.equal(new Set(x.split('-')).size,5,x);assert.ok(k.some(x=>x.split('-').includes('05')&&x.split('-').includes('5')))});
test('a lineup that starts again each quarter: the substitutions the reader adds have no leading zero either',()=>{const{game:g,teams}=read({women:true,periods:[['09:40 A GOOD LAYUP ABEL,ANA','09:10 A SUB OUT ABEL,ANA','09:10 A SUB IN FREY,FAY','09:00 A GOOD LAYUP FREY,FAY'],['09:30 A GOOD LAYUP ABEL,ANA'],['09:30 A GOOD LAYUP ABEL,ANA'],['09:30 A GOOD LAYUP ABEL,ANA']],boxes:{A:{points:10,fga:5,fgm:5},H:{}}},'away');
  const all=[...g.starters[g.away],...g.starters[g.home],...teams[g.away].roster.map(p=>p.no),...teams[g.home].roster.map(p=>p.no),...g.events.flatMap(e=>[e.player,e.in,e.out,e.assist,e.steal])].filter(x=>x!=null);
  assert.deepEqual(all.filter(x=>typeof x!=='string'||/^0/.test(x)),[]);assert.ok(g.events.some(e=>e.type==='sub'&&e.in==='1'&&e.out==='10'),'Abel comes back as "1"')});
