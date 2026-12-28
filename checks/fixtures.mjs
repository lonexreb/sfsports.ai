// Five small games, answers worked out by hand from MEASURES.md. A = us, B = opponent.
import {game} from './lib.mjs';
const N=null;
export const FX=[];
const add=(name,g,poss,us,opp,parts={})=>FX.push({name,g,poss,us,opp,parts});
/* F1: and-one made, and-one missed + own rebound + putback, team rebound after a missed last free throw, steal then score, period end with nothing.
 A1 20:00-19:50 layup+ and ft+ = 3 pts, ends ft, first shot 10 s
 B1 19:50-19:28 three-, A def reb = 0, first 20 s
 A2 19:28-19:22 stolen = 0, no shot
 B2 19:22-19:18 dunk = 2, first 4 s                      <- 2 points right after our turnover
 A3 19:18-18:50 jumper+ (foul), ft-, own reb, layup+ = 4, first 18 s, 2 of them after the rebound
 B3 18:50-18:40 turnover, no steal = 0
 A4 18:40-18:10 ft-,ft-, TEAM off reb, three+ = 3, first 30 s, all 3 after the rebound  <- 3 points after their turnover
 B4 18:10-17:50 jumper-, off, layup-, team off, three+ = 3, first 10 s, all after first rebound
 A then holds the ball to the end with no event: no possession. A 10 on 4, B 5 on 4. */
add('F1 and-one, putback, team rebound, steal then score',game('F1',['20:00 start','19:50 A 4 layup+ a11','19:50 B 1 foul','19:50 A 4 ft+ 1/1','19:30 B 2 three-','19:28 A 5 def','19:22 A 11 to s2','19:18 B 2 dunk+',
 '19:00 A 23 jumper+','19:00 B 3 foul','19:00 A 23 ft- 1/1','18:58 A 5 off','18:50 A 5 layup+ a4','18:40 B 3 to','18:20 B 1 foul','18:20 A 4 ft- 1/2','18:20 A 4 ft- 2/2','18:19 A team off','18:10 A 11 three+ a4',
 '18:00 B 4 jumper-','17:58 B 5 off','17:57 B 5 layup-','17:56 B team off','17:50 B 1 three+ a2','00:00 end'],[10,5]),
 [['A',3,'ft','20:00','19:50',10,0],['B',0,'def_rebound','19:50','19:28',20,0],['A',0,'turnover','19:28','19:22',N,0],['B',2,'shot','19:22','19:18',4,0],['A',4,'shot','19:18','18:50',18,1],['B',0,'turnover','18:50','18:40',N,0],['A',3,'shot','18:40','18:10',30,1],['B',3,'shot','18:10','17:50',10,2]],
 {M01:[10,4],M02:[1,4],M03:[2,3],M04:[4,4],M05:[4,4],M06:[1,4],M07:[1,4],M08:[2,1],M09:[2,2],M10:[1,3],M11:[3,4],M12:[0,3],M14:[3,4],M16:[5,4],M17:[0,4]},
 {M01:[5,4],M02:[2,5],M03:[2,3],M04:[0,5],M05:[2,5],M06:[1,4],M07:[0,4],M08:[3,1],M09:[2,3],M10:[0,2],M11:[5,4],M12:[1,3],M14:[1,2],M16:[10,4],M17:[4,4]},
 {M05:{layup:[2,2],other:[1,1],three:[1,1]},M13:{quick:[0,0],slow:[10,3]},M14:{'11>4':1,'4>5':1,'4>11':1},M15:{'11,23,30,4,5':[10,5,4]}});
/* F2: missed last ft rebounded by the offence, same-clock layup, other team's free throws at the clock of a made shot (NOT an and-one), a shot exactly 8 s in, period end after an offensive rebound, overtime.
 A1 20:00-19:51 ft+ ft- off layup+ = 3, first shot 9 s (not quick)
 B1 19:51-19:51 ft+ ft+ = 2, 0 seconds, no shot
 A2 19:51-19:41 three- at exactly 8 s (quick) = 0
 B2 19:41-19:30 stolen = 0;  A3 19:30-19:26 dunk = 2, 4 s (quick)
 B3 19:26-00:00 jumper-, team off, time runs out = 0, first 26 s
 B4 period 2, 20:00-19:40 three = 3, 20 s;  A4 19:40-00:03 turnover, no steal
 A5 overtime 05:00-04:54 three = 3, 6 s (quick);  B5 04:54-04:30 stolen; nothing after.  A 8 on 5, B 5 on 5.
 Our only turnover has no opponent possession after it: M08 = 0/1. Theirs: 2 points then none = 2/2. */
add('F2 same clock, own rebound of a free throw, period end, overtime',game('F2',['20:00 start','19:52 B 1 foul','19:52 A 4 ft+ 1/2','19:52 A 4 ft- 2/2','19:51 A 23 off','19:51 A 23 layup+','19:51 A 5 foul','19:51 B 2 ft+ 1/2','19:51 B 2 ft+ 2/2','19:43 A 11 three-','19:41 B 3 def','19:30 B 3 to s4','19:26 A 4 dunk+','19:00 B 5 jumper-','18:55 B team off','00:00 end',
 '20:00 start','19:40 B 1 three+ a4','00:03 A 4 to','00:00 end','05:00 start','04:54 A 5 three+ a4','04:30 B 2 to s4','00:00 end'],[8,5]),
 [['A',3,'shot','20:00','19:51',9,1],['B',2,'ft','19:51','19:51',N,0],['A',0,'def_rebound','19:51','19:41',8,0],['B',0,'turnover','19:41','19:30',N,0],['A',2,'shot','19:30','19:26',4,0],['B',0,'period','19:26','00:00',26,1],['B',3,'shot','20:00','19:40',20,0],['A',0,'turnover','19:40','00:03',N,0],['A',3,'shot','05:00','04:54',6,0],['B',0,'turnover','04:54','04:30',N,0]],
 {M01:[8,5],M02:[2,4],M03:[2,2],M04:[2,4],M05:[3,4],M06:[1,5],M07:[0,5],M08:[0,1],M09:[1,2],M10:[0,1],M11:[0,5],M12:[3,4],M14:[1,3],M16:[5,5],M17:[2,5]},
 {M01:[5,5],M02:[1,2],M03:[0,1],M04:[2,2],M05:[1,2],M06:[2,5],M07:[2,5],M08:[2,2],M09:[1,1],M10:[1,2],M11:[2,5],M12:[0,2],M14:[1,1],M16:[8,5],M17:[2,5]},
 {M05:{layup:[2,2],other:[0,0],three:[1,2]},M13:{quick:[5,3],slow:[3,1]},M14:{'4>5':1},M15:{'11,23,30,4,5':[8,5,5]}});
/* F3: one turnover and nothing else. Everything without a denominator is null, not 0 and not NaN. */
const z=[0,0];
add('F3 division by zero',game('F3',['20:00 start','10:00 A 4 to','00:00 end'],[0,0]),[['A',0,'turnover','20:00','10:00',N,0]],
 {M01:[0,1],M02:z,M03:z,M04:z,M05:z,M06:[1,1],M07:[0,1],M08:[0,1],M09:z,M10:z,M11:z,M12:z,M14:z,M16:z,M17:z},
 {M01:z,M02:z,M03:z,M04:z,M05:z,M06:z,M07:z,M08:z,M09:z,M10:z,M11:[0,1],M12:z,M14:z,M16:[0,1],M17:[0,1]},{});
/* F4: a substitution between possessions.
 starters 4,11,23,30,5: A three (3), B layup (2)  -> for 3, against 2, 1 possession
 12 in for 4: A jumper-, B def; B three-, A def; A layup (2) -> for 2, against 0, 2 possessions */
add('F4 lineups',game('F4',['20:00 start','19:45 A 4 three+','19:30 B 2 layup+','19:30 A sub 12 4','19:10 A 11 jumper-','19:08 B 1 def','18:50 B 3 three-','18:48 A 12 def','18:30 A 12 layup+ a5','00:00 end'],[5,2]),
 [['A',3,'shot','20:00','19:45',15,0],['B',2,'shot','19:45','19:30',15,0],['A',0,'def_rebound','19:30','19:08',20,0],['B',0,'def_rebound','19:08','18:48',18,0],['A',2,'shot','18:48','18:30',18,0]],
 {M01:[5,3],M02:[1,3],M03:[1,2],M04:[0,3],M05:[2,3],M06:[0,3],M07:[0,3],M08:z,M09:[0,1],M10:[1,1],M11:[0,2],M12:[0,3],M14:[1,2],M16:[2,2],M17:[0,2]},
 {M01:[2,2],M02:[1,2],M03:[1,1],M04:[0,2],M05:[1,2],M06:[0,2],M07:[0,2],M08:z,M09:[0,1],M10:[1,1],M11:[0,3],M12:[0,2],M14:[0,1],M16:[5,3],M17:[0,3]},
 {M05:{layup:[1,1],other:[0,1],three:[1,1]},M13:{quick:[0,0],slow:[5,3]},M14:{'5>12':1},M15:{'11,23,30,4,5':[3,2,1],'11,12,23,30,5':[2,0,2]}});
/* F5: steal and layup at the same clock, missed and-one, two offensive rebounds, steal straight back, three free throws.
 A1 20:00-19:50 stolen. B1 19:50-19:40 layup+ (0 s), ft-, off, jumper-, off, three+ = 5, of which 3 after the first rebound; 2 rebounds
 A2 19:40-19:30 stolen. B2 19:30-19:25 stolen back = 0. A3 19:25-19:20 layup = 2 (5 s)
 B3 19:20-19:00 ft+ ft- ft+ = 2 (missing the MIDDLE one ends nothing). A4 19:00-00:00 three- (10 s), off, time out = 0.  A 2 on 4, B 7 on 3.
 M08 us: 5 after the first, 0 after the second = 5/2. M08 them: 2 after their one turnover = 2/1. */
add('F5 same-clock steal and score, two rebounds, three free throws',game('F5',['20:00 start','19:50 A 4 to s1','19:50 B 1 layup+','19:50 A 5 foul','19:50 B 1 ft- 1/1','19:49 B 3 off','19:45 B 3 jumper-','19:44 B 4 off','19:40 B 4 three+ a3','19:30 A 11 to s2','19:25 B 2 to s11','19:20 A 11 layup+','19:00 A 4 foul','19:00 B 5 ft+ 1/3','19:00 B 5 ft- 2/3','19:00 B 5 ft+ 3/3','18:50 A 23 three-','18:49 A 23 off','00:00 end'],[2,7]),
 [['A',0,'turnover','20:00','19:50',N,0],['B',5,'shot','19:50','19:40',0,2],['A',0,'turnover','19:40','19:30',N,0],['B',0,'turnover','19:30','19:25',N,0],['A',2,'shot','19:25','19:20',5,0],['B',2,'ft','19:20','19:00',N,0],['A',0,'period','19:00','00:00',10,1]],
 {M01:[2,4],M02:[1,2],M03:[1,1],M04:[0,2],M05:[1,2],M06:[2,4],M07:[2,4],M08:[5,2],M09:[1,1],M10:[0,2],M11:[3,3],M12:[1,2],M14:[0,1],M16:[7,3],M17:[4,3]},
 {M01:[7,3],M02:[1,3],M03:[1,2],M04:[4,3],M05:[2,3],M06:[1,3],M07:[1,3],M08:[2,1],M09:[2,2],M10:[0,1],M11:[0,4],M12:[1,1],M14:[1,2],M16:[2,4],M17:[0,4]},
 {M05:{layup:[1,1],other:[0,0],three:[0,1]},M13:{quick:[2,1],slow:[0,1]},M14:{},M15:{'11,23,30,4,5':[2,7,4]}});
