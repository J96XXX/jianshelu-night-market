import {test} from 'node:test'
import assert from 'node:assert/strict'
import {games,available,schedule,prize,settle,side,gomoku,five,place,reply,album,flip,rhythm,beat,beach,steps,possible,dig} from './streetGames.js'
import {route,wish,nearestStall} from './wish.js'
const seed=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/2**32)
const middle=()=>.5

test('gomoku: both colours, all four axes, edges, interior last move, overlines',()=>{
 for(const [start,step] of [[0,1],[10,side],[0,side+1],[10,side-1],[115,1]]){
  for(const color of [1,2]){
   const b=gomoku().board
   for(let k=0;k<4;k++)b[start+k*step]=color
   assert.equal(five(b,start),null)
   b[start+step*4]=color
   assert.equal(five(b,start+step*2).length,5)
   b[start+step*5]=color
   assert.equal(five(b,start+step*2).length,6)
  }
 }
})
test('gomoku: no wraparound across a row, no mixed runs or wins on empty cells',()=>{
 const b=gomoku().board
 for(const i of [8,9,10,11,12,13,14])b[i]=2
 assert.ok(!five(b,10)&&!five(b,12)&&!five(b,18))
 b.fill(0);b.set([1,1,2,1,1,1])
 assert.ok(!five(b,3))
})
test('gomoku: alternating turns, occupied cells, winning move locks both sides',()=>{
 const g=gomoku()
 assert.ok(!place(g,-1,1)&&!place(g,0,2))
 for(let i=0;i<4;i++){
  assert.ok(place(g,i,1))
  assert.ok(!place(g,i,2))
  assert.ok(place(g,11+i,2))
 }
 assert.ok(place(g,4,1))
 assert.equal(g.line.length,5)
 assert.ok(!g.turn&&!place(g,15,2))
})
test('gomoku: the last empty point can end in a draw',()=>{
 const g=gomoku()
 g.board.forEach((_,i)=>g.board[i]=((i%side+2*Math.floor(i/side))%4<2?1:2))
 const last=g.board[120]
 g.turn=last;g.board[120]=0
 assert.equal(reply(g.board,1),120)
 place(g,120,last)
 assert.equal(g.line,null)
 assert.equal(g.turn,0)
 g.board.forEach((_,i)=>assert.ok(!five(g.board,i)))
 assert.equal(reply(g.board,1),-1)
})
test('AI: takes immediate win ahead of defence at both difficulties, never mutates search board',()=>{
 for(const level of [0,1]){
  const g=gomoku()
  g.board.set([1,1,1,1]);g.board.set([2,2,2,2],55)
  const copy=g.board.slice()
  const i=reply(g.board,level,seed(7))
  assert.deepEqual(g.board,copy)
  assert.equal(i,59)
  g.turn=2
  place(g,i,2)
  assert.ok(!g.turn&&g.line.length===5)
 }
})
test('AI: expert closes horizontal, vertical, diagonal and gapped threats',()=>{
 for(const [start,step] of [[0,1],[10,11],[0,12],[10,10]]){
  for(const gap of [1,2,4]){
   const b=gomoku().board
   for(let k=0;k<5;k++)if(k!==gap)b[start+k*step]=1
   assert.equal(reply(b,1,seed(9)),start+gap*step)
  }
 }
})
test('AI: novice leaves openings, expert blocks the same position',()=>{
 const b=gomoku().board
 b.set([1,1,1,1],55)
 assert.notEqual(reply(b,0,middle),59)
 assert.equal(reply(b,1,middle),59)
})
test('AI: seeded novice is beatable and both levels play legal full games',()=>{
 const g=gomoku(),random=seed(2)
 for(let at=55;at<=59;at++){
  assert.ok(place(g,at,1))
  if(g.turn)assert.ok(place(g,reply(g.board,0,random),2))
 }
 assert.ok(g.line&&g.board[g.last]===1)
 for(let r=0;r<16;r++){
  const p=gomoku()
  while(p.turn){
   const cpu=p.turn===2
   const view=cpu?p.board:p.board.map(x=>x?3-x:0)
   assert.ok(place(p,reply(view,cpu?r%2:0,random),p.turn))
  }
  assert.ok(p.line||!p.board.includes(0))
 }
})
test('memory: six shuffled pairs, duplicate taps and mismatches never leak a third card',()=>{
 const g=album(seed(2)),j=g.deck.findIndex(x=>x!==g.deck[0])
 assert.deepEqual(g.deck.slice().sort(),[0,0,1,1,2,2,3,3,4,4,5,5])
 assert.notDeepEqual(g.deck,album(seed(3)).deck)
 flip(g,0);flip(g,0);assert.equal(g.left,11)
 flip(g,j);flip(g,10)
 assert.deepEqual(g.open,[0,j]);assert.equal(g.left,10)
})
test('memory: last-turn match wins, solved cards are locked, no turns left loses',()=>{
 const g=album(seed(1))
 g.left=6
 for(let k=0;k<6;k++){
  const i=g.deck.indexOf(k)
  flip(g,i)
  assert.equal(flip(g,g.deck.lastIndexOf(k)),k===5?'win':undefined)
  flip(g,i);assert.equal(g.open.length,0)
 }
 const h=album(seed(1));h.left=1
 flip(h,0)
 assert.equal(flip(h,h.deck.findIndex(x=>x!==h.deck[0])),'loss')
})
test('rhythm: perfect/delayed hits and the inclusive 160 ms judgement edge',()=>{
 const g=rhythm(middle)
 g.beats.forEach(({t},i)=>{
  beat(g,t+[0,-160,160][i%3],true)
  beat(g,t,true)
 })
 assert.equal(beat(g,15000),'win')
 assert.deepEqual([g.hits,g.perfect],[12,4])
})
test('rhythm: early spam consumes one beat, missed and late beats cannot be reclaimed',()=>{
 const g=rhythm(middle)
 beat(g,1200,true);beat(g,1400,true);beat(g,2361,true)
 assert.equal(g.hits,0)
 assert.deepEqual(g.beats.slice(0,2).map(b=>b.mark),['抢拍','漏拍'])
 assert.equal(beat(g,15000),'loss')
})
test('rhythm: 7 loses, 8 wins and final four notes are faster',()=>{
 for(const hits of [7,8]){
  const g=rhythm(seed(2))
  assert.ok(g.beats[11].t-g.beats[10].t<g.beats[1].t-g.beats[0].t)
  for(const {t} of g.beats.slice(0,hits))beat(g,t,true)
  assert.equal(beat(g,15000),hits===8?'win':'loss')
 }
})
test('beach: Manhattan distance, no repeated attempts or digging excluded sand',()=>{
 assert.equal(steps(5,30),10)
 assert.equal(steps(0,7),2)
 const g=beach(()=>7/36)
 dig(g,14);dig(g,14);dig(g,35)
 assert.equal(g.left,2)
 assert.ok(!possible(g,35)&&possible(g,7))
 dig(g,21)
 assert.equal(dig(g,2),'loss')
 assert.equal(dig(g,7),undefined)
})
test('beach: all 36 targets are solvable in at most three digs without knowing the answer',()=>{
 for(let target=0;target<36;target++){
  const g=beach(()=>(target+.5)/36)
  let result
  for(let i=0;i<36&&!result;i++)if(possible(g,i))result=dig(g,i)
  assert.equal(result,'win')
 }
})
test('economy: separate one-time difficulty wins, smaller repeats, no double payment',()=>{
 const s={money:0},r={id:'dou',level:0}
 assert.equal(settle(s,r,'win'),8)
 assert.equal(settle(s,r,'win'),0)
 assert.equal(prize(s,'dou',0),2)
 assert.equal(settle(s,{id:'dou',level:1},'win'),16)
 assert.equal(settle(s,{id:'dou',level:0},'win'),2)
 assert.equal(s.money,26)
 assert.deepEqual(s.gameWins.dou,[2,1])
})
test('economy: losses and draws are free and cannot be resettled',()=>{
 const s={money:108}
 for(const id in games)for(const outcome of ['loss','draw']){
  const r={id,level:0}
  assert.equal(settle(s,r,outcome),0)
  assert.equal(settle(s,r,'win'),0)
 }
 assert.equal(s.money,108);assert.ok(!s.gameWins)
})
test('duty: opening inclusive, closing exclusive, two original storytellers stay available',()=>{
 for(const [id,g] of Object.entries(games)){
  assert.ok(available(g,20))
  if(g.hours){
   assert.ok(available(g,g.hours[0])&&!available(g,g.hours[1]))
   assert.ok(!available(g,g.hours[0]-.001)&&available(g,g.hours[1]-.001))
   assert.ok(schedule(g).includes(':00'))
  }else for(let i=0;i<24;i++)assert.ok(available(g,i))
 }
})
test('wishes: pre-fulfilled objectives and each original completion condition',()=>{
 const state={tasted:new Set([2,3,4]),skateJumps:1,hits:3}
 assert.ok(wish('chen',state,[]))
 assert.equal(wish('chen',state,[{name:'茉莉奶茶',qty:1}]),'')
 for(const id of ['linwan','ajie','zhou'])assert.equal(wish(id,state,[]),'')
 state.hits=0;assert.ok(wish('zhou',state,[]))
 state.dancedAtZhou=true;assert.equal(wish('zhou',state,[]),'')
})
test('wishes: route targets both axes, shows closed hours and changes after tea pickup',()=>{
 const d={id:'chen',name:'老陈',x:-2.45,z:37.5}
 const world={doors:[{name:'茶百道',z:-119.5,side:-1,closed:true,schedule:'09:00–22:00'}]}
 const [label,z,x]=route(d,{},[],world)
 assert.match(label,/09:00/);assert.deepEqual([z,x],[-119.5,-6.17])
 assert.deepEqual(route(d,{},[{name:'茉莉奶茶',qty:1}],world),['老陈 · 可交付',37.5,-2.45])
})
test('wishes: skip tasted stalls, prefer open ones, leave a fallback at night',()=>{
 const state={player:{x:0,z:0},tasted:new Set([0])}
 const world={stalls:[{id:0,x:1,z:0},{id:1,x:2,z:0,closed:true},{id:2,x:5,z:0},{id:3,x:7,z:0}]}
 assert.equal(nearestStall(world,state).id,2)
 world.stalls.forEach(s=>s.closed=true)
 assert.equal(nearestStall(world,state).id,1)
})
test('records: best performance survives repeats, difficulty levels remain separate',async()=>{
 const {recordText}=await import('./streetGames.js')
 const s={money:0}
 for(const moves of [9,6,10])settle(s,{id:'dou',level:0,moves},'win')
 settle(s,{id:'dou',level:1,moves:13},'win')
 assert.equal(recordText(s,'dou',0),'6 手')
 assert.equal(recordText(s,'dou',1),'13 手')
 for(const hits of [9,12,8])settle(s,{id:'zhou',level:0,hits},'win')
 assert.equal(recordText(s,'zhou'),'12 拍')
 settle(s,{id:'hai',level:0,left:1},'win')
 assert.equal(recordText(s,'hai'),'2 铲')
 settle(s,{id:'linwan',level:0,left:3},'win')
 assert.equal(recordText(s,'linwan'),'8 回合')
})
