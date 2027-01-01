// Rules, payouts and schedules are independent of the DOM and the city clock.
export const games={
 dou:{title:'炭火五子棋',place:'香辣烧烤旁',stamp:'棋',hours:[16,22],prizes:[8,16],
  invite:'烤串还在翻面，咱俩先下一盘？',
  rules:'你执黑先手，横、竖、斜连满五子就赢。点交叉点预览，再点同一处落子。高手会抢先封堵。'},
 linwan:{title:'底片配对',place:'银行路段',stamp:'影',prizes:[9],
  invite:'我把夜市拍了个遍。帮我把同一家的照片放在一起吧。',
  rules:'每回合翻两张，一样就收下。11 回合内配齐 6 对小吃。记住刚才翻错的照片，下次还能用。'},
 zhou:{title:'广场鼓点',place:'步行广场',stamp:'鼓',prizes:[8],
  invite:'我来带拍，你敲鼓。先稳住，后四拍要加速！',
  rules:'圆点从右滑来，进入金框就点鼓面或按空格。每拍只认第一次敲击，12 拍命中 8 次就赢。'},
 hai:{title:'沙滩寻贝',place:'海滨沙滩',stamp:'贝',hours:[7,23],prizes:[6],
  invite:'刚才退潮，沙里留了一枚彩贝。你猜藏在哪儿？',
  rules:'有 3 铲机会。数字是到彩贝的横竖总格数，斜走算两格。暗格已排除，试着用两条线索锁定亮格。'}
}
export const playmates=[
 {id:'dou',name:'豆豆',role:'烧烤摊旁的孩子',look:5,x:-1.94,z:22.68,angle:1.42,scale:.74,ring:0xffbb47},
 {id:'hai',name:'海姨',role:'赶海人',look:4,x:42.6,z:85,angle:.5,scale:.97,ring:0x5ef3d6}
]
export const available=(g,h)=>!g.hours||h>=g.hours[0]&&h<g.hours[1]
export const schedule=g=>g.hours?g.hours.map(h=>String(h).padStart(2,'0')+':00').join('–'):'全天'
export const prize=(state,id,level)=>state.gameWins?.[id]?.[level]?2:games[id].prizes[level]
// A smaller value always wins. For the drum game use missed beats.
export function recordText(state,id,level=0){
 const value=state.gameBest?.[id]?.[level]
 if(value===undefined)return ''
 return id==='zhou'?(12-value)+' 拍':value+(id==='dou'?' 手':id==='hai'?' 铲':' 回合')
}
export function settle(state,round,result){
 if(round.result)return 0
 round.result=result
 if(result!=='win')return 0
 const {id,level}=round
 const amount=prize(state,id,level)
 const wins=(state.gameWins??={})[id]??=[0,0]
 wins[level]++
 const score=id==='dou'?round.moves:id==='linwan'?11-round.left:id==='zhou'?12-round.hits:3-round.left
 if(Number.isFinite(score)){
  const best=(state.gameBest??={})[id]??=[]
  best[level]=Math.min(score,best[level]??Infinity)
 }
 state.money+=amount
 state.festival?.light(5)
 return amount
}

export const side=11
const dirs=[[1,0],[0,1],[1,1],[1,-1]]
const within=(x,y)=>x>=0&&y>=0&&x<side&&y<side
// Each ray is bounded on both axes so two ends of adjacent rows never join.
export function five(board,at){
 const color=board[at]
 if(!color)return null
 for(const [dx,dy] of dirs){
  const line=[at]
  for(const sign of [-1,1]){
   let x=at%side+dx*sign,y=Math.floor(at/side)+dy*sign
   while(within(x,y)&&board[y*side+x]===color){
    line.push(y*side+x)
    x+=dx*sign;y+=dy*sign
   }
  }
  if(line.length>=5)return line
 }
 return null
}
export function place(game,at,color){
 if(game.result||game.turn!==color||game.board[at]!==0)return false
 if(color===1)game.moves++
 game.board[at]=color
 game.last=at
 game.line=five(game.board,at)
 game.turn=game.line||!game.board.includes(0)?0:3-color
 return true
}
export const gomoku=()=>({board:new Uint8Array(side*side),moves:0,turn:1,last:-1})
// Evaluate every unobstructed five-cell window crossing a candidate. Overlapping
// windows naturally favour two open ends and intersecting threats.
function strength(b,i,color){
 const x=i%side,y=Math.floor(i/side)
 let total=0
 for(const [dx,dy] of dirs){
  for(let start=-4;start<=0;start++){
   if(!within(x+dx*start,y+dy*start)||!within(x+dx*(start+4),y+dy*(start+4)))continue
   let n=0
   for(let k=start;k<start+5;k++){
    const cell=b[(y+dy*k)*side+x+dx*k]
    if(cell===3-color){n=-1;break}
    if(cell===color)n++
   }
   if(n===4)return 1e6
   if(n>=0)total+=[1,9,120,2400][n]
  }
 }
 return total
}
export function reply(b,level,random=Math.random){
 let best=-1,score=-1
 for(let i=0;i<b.length;i++){
  if(b[i])continue
  const own=strength(b,i,2),block=strength(b,i,1)
  if(own===1e6)return i
  const value=level?(block===1e6?1e5:own+block*.94)+random()*4
   :Math.min(own,220)+Math.min(block,80)+random()*520
  if(value>score){score=value;best=i}
 }
 return best
}

export function album(random=Math.random){
 const deck=Array.from({length:12},(_,i)=>i%6)
 for(let i=deck.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1))
  ;[deck[i],deck[j]]=[deck[j],deck[i]]
 }
 return {deck,found:new Set(),open:[],left:11}
}
export function flip(g,i){
 if(g.result||g.left<=0||g.deck[i]===undefined||g.open.length===2||g.open.includes(i)||g.found.has(i))return
 g.open.push(i)
 if(g.open.length===2){
  g.left--
  if(g.deck[g.open[0]]===g.deck[i]){
   g.open.forEach(k=>g.found.add(k))
   g.open=[]
   if(g.found.size===12)return 'win'
  }
  if(!g.left)return 'loss'
 }
}

export const beachSize=6
export const steps=(a,b)=>Math.abs(a%beachSize-b%beachSize)+Math.abs(Math.floor(a/beachSize)-Math.floor(b/beachSize))
export const beach=(random=Math.random)=>({shell:Math.floor(random()*beachSize**2),clues:new Map(),left:3})
export function possible(g,i){
 if(g.clues.has(i)||i<0||i>=beachSize**2)return false
 for(const [k,n] of g.clues)if(steps(i,k)!==n)return false
 return true
}
export function dig(g,i){
 if(g.result||!g.left||!possible(g,i))return
 const n=steps(i,g.shell)
 g.clues.set(i,n)
 g.left--
 if(!n)return 'win'
 if(!g.left)return 'loss'
}

export const tolerance=160
export function rhythm(random=Math.random){
 let t=1400
 const beats=Array.from({length:12},(_,i)=>{
  if(i)t+=i<4?800:i<8?(random()<.5?640:820):520
  return {t}
 })
 return {beats,hits:0,perfect:0}
}
// Own the closest beat up to half the interval. Early tapping spends that beat.
export function beat(g,time,tap=false){
 if(g.result)return
 let next=0
 while(next<g.beats.length&&time>g.beats[next].t+tolerance){
  g.beats[next].mark??='漏拍'
  next++
 }
 if(next===g.beats.length)return g.hits>=8?'win':'loss'
 const b=g.beats[next]
 if(!tap||b.mark||time<b.t-260)return
 const delta=Math.abs(time-b.t)
 if(delta>tolerance)b.mark='抢拍'
 else{
  g.hits++
  b.mark=delta<=65?'正中':'合拍'
  if(delta<=65)g.perfect++
 }
}
