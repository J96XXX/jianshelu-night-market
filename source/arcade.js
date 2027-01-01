import {side,gomoku,place,reply,album,flip,rhythm,beat,beach,beachSize,dig,possible,prize,settle,recordText} from './streetGames.js'

// Small two-colour illustrations, shared between both copies of each photo.
const photos=[
 ['烤串','<path d="M7 42 41 8"/><path fill="#ee8652" d="m9 28 9-9 10 10-9 9zm13-13 8-8 10 10-8 8z"/>'],
 ['奶茶','<path d="m23 19 9-15h8"/><path fill="#f2c176" d="M10 15h28l-4 28H14z"/><path d="M7 15h34M17 34h2m5-4h2m3 7h2"/>'],
 ['西瓜','<path fill="#91c682" d="M3 14a21 21 0 0 0 42 0z"/><path fill="#ff7463" d="M8 14a16 16 0 0 0 32 0z"/><path d="M16 18v1m16-1v1m-8 3v1"/>'],
 ['面条','<path d="M11 19q9-23 19 0m7-1Q25 1 20 19M30 12 44 3M32 15l13-7"/><path fill="#67cbbb" d="M3 21h42a21 21 0 0 1-42 0z"/><path d="M8 29h32M16 43h16"/>'],
 ['冰棒','<path d="M24 32v12"/><path fill="#f99bb0" d="M11 33V16a13 13 0 0 1 26 0v17z"/><path d="M18 14v11m11-11v11"/>'],
 ['煎蛋','<path fill="#fff9d9" d="M19 5q14-4 17 10c1 6 10 5 8 14-3 14-16 9-24 13C2 49-1 23 9 18Q12 7 19 5z"/><circle cx="24" cy="24" r="9" fill="#ffb220"/>']
]
const shell='<path fill="#fb9677" d="M18 41 4 22C-1 1 49 1 44 22L30 41Z"/><path d="M24 9v27M12 14l9 22m15-22-9 22M16 41h16"/>'
const art=path=>'<svg aria-hidden="true" viewBox="0 0 48 48" stroke="#38283a" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>'
const el=id=>document.getElementById(id)
const make=(cls,text='',fn)=>{
 const b=document.createElement(fn?'button':'div')
 b.className=cls
 b.textContent=text
 if(fn)b.onclick=fn
 return b
}
const startGame={dou:gomoku,linwan:album,zhou:rhythm,hai:beach}
const levelName=['入门','高手']

export function createArcade(state,sound,modal,hud){
 let host=null,id,game,g,buttons=[],cells=[],cursor=0,preview=-1,elapsed=0,last=null,due=0,paused=false
 const pane=el('arcade'),card=el('playCard'),board=el('playBoard'),info=el('playStatus'),actions=el('playActions')
 function controls(list){
  buttons=list.map(([text,fn],i)=>make(i?'alt':'primary',text,fn))
  actions.replaceChildren(...buttons)
 }
 function feedback(won=false){
  if(!state.muted)sound.note(won?680:320,won?1100:140,won?.18:.055,won?.15:.1)
 }
 function open(p){
  modal(true)
  host=p
  el('playCopy').scrollTop=0
  id=p.storyDef.id
  sound.panel(true,id==='zhou')
  game=p.game
  pane.hidden=false
  hud.toast('')
  el('playHost').textContent=game.place+'　/　'+p.storyDef.name
  el('playName').textContent=game.title
  el('playBadge').textContent=game.stamp
  intro()
 }
 function intro(){
  g=null
  resume()
  due=0
  card.className='intro'
  board.replaceChildren()
  el('playRules').textContent=game.rules
  el('playQuote').textContent='「'+game.invite+'」'
  const records=game.prizes.map((_,level)=>{
   const best=recordText(state,id,level)
   return best&&(id==='dou'?levelName[level]+' ':'')+best
  }).filter(Boolean)
  info.textContent='免费参加 · '+(id==='dou'?'各难度首胜单独计奖':'首胜领章')+'，复胜 ¥2，输平不扣钱'+
   (records.length?'　最佳 · '+records.join(' / '):'')
  controls(game.prizes.map((_,i)=>[(id==='dou'?levelName[i]:'开始挑战')+'  +¥'+prize(state,id,i),()=>start(i)]))
 }
 function exit(){
  if(!host)return
  const result=g?.result
  host.social=.6
  host=g=null
  resume()
  due=0
  pane.hidden=true
  board.replaceChildren()
  actions.replaceChildren()
  cells=buttons=[]
  modal(false)
  if(result)hud.toast(game.title+' · '+(result==='win'?'获胜　余额 ¥'+state.money:result==='draw'?'和棋':'下次再战'))
 }
 function done(result,detail){
  if(g.result)return
  el('playCopy').scrollTop=0
  const amount=settle(state,g,result)
  due=0
  feedback(result==='win')
  card.className='live finished '+result
  info.textContent=(amount?'胜利 +¥'+amount+'　余额 ¥'+state.money:result==='loss'?'惜败 · 不扣钱':'和棋 · 不扣钱')+'　'+detail
  el('playRules').textContent=amount?'已盖章 · '+(id==='dou'?levelName[g.level]:'')+'最佳 '+recordText(state,id,g.level):'换个思路，再试一次？'
  controls([['再来一局 +¥'+prize(state,id,g.level),()=>start(g.level)],[id==='dou'?'换难度':'规则',intro]])
 }
 function suspend(){
  last=null
  if(!g||g.result||paused)return
  paused=true
  card.classList.add('stopped')
  el('playResume').hidden=false
 }
 function resume(){
  paused=false
  last=null
  card.classList.remove('stopped')
  el('playResume').hidden=true
 }
 el('playExit').onclick=exit
 el('playResume').onclick=resume
 if(typeof window!=='undefined'){
  window.addEventListener('blur',suspend)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
 }
 function start(level){
  g=Object.assign(startGame[id](),{id,level})
  el('playCopy').scrollTop=0
  elapsed=due=cursor=0
  last=null
  preview=-1
  card.className='live'
  board.className=id
  board.replaceChildren()
  controls([])
  if(id==='zhou'){
   el('playRules').textContent='圆点入框就敲 · 12 拍中 8 拍过关'
   const lane=make('lane')
   cells=g.beats.map(()=>make('beat'))
   lane.append(...cells)
   const drum=make('drum','击鼓',()=>{})
   drum.onpointerdown=e=>{e.preventDefault();strike()}
   drum.onclick=e=>{if(!e.detail)strike()}
   board.append(lane,drum)
   drawRhythm()
   return
  }
  const count=id==='dou'?side**2:id==='hai'?beachSize**2:12
  cells=Array.from({length:count},(_,i)=>make('','',()=>select(i)))
  board.append(...cells)
  if(id==='dou'){
   el('playRules').textContent=levelName[level]+' · 黑先白后，五子连线获胜'
   cursor=60
   controls([['确认落子',()=>select(preview)]])
   drawStones()
  }else if(id==='linwan'){
   el('playRules').textContent='翻两张相同的小吃，配齐 6 对'
   drawAlbum()
  }else{
   el('playRules').textContent='数字是横竖总格数 · 在亮格里找彩贝'
   drawBeach()
  }
 }
 function drawStones(){
  cells.forEach((b,i)=>{
   const stone=g.board[i]
   b.className=(stone===1?'black':stone===2?'white':i===preview?'preview':[24,30,60,90,96].includes(i)?'star':'')+
    (g.line?.includes(i)?' five':i===g.last?' last':'')
   b.setAttribute('aria-label',String.fromCharCode(65+i%side)+(1+Math.floor(i/side))+(stone===1?' 黑子':stone?' 白子':''))
  })
  buttons[0].disabled=preview<0||g.turn!==1
  info.textContent=g.turn===2?'豆豆正在想…':preview<0?'你执黑 · 点两次落子，或方向键 + 空格':'落在 '+cells[preview].getAttribute('aria-label')+' ？再点一次确认'
 }
 function stone(i){
  if(!place(g,i,g.turn))return
  sound.click('stone')
  preview=-1
  drawStones()
  if(g.line)done(g.board[i]===1?'win':'loss',g.board[i]===1?g.moves+' 手连五':'白棋连五')
  else if(!g.turn)done('draw','棋盘已满')
  else if(g.turn===2)due=elapsed+390
 }
 function drawAlbum(){
  cells.forEach((b,i)=>{
   const found=g.found.has(i),up=found||g.open.includes(i)||g.result
   const [name,path]=photos[g.deck[i]]
   b.className=found?'found':up?'turned':'back'
   b.innerHTML=up?art(path)+'<span>'+name+'</span>':String(i+1).padStart(2,'0')
   b.setAttribute('aria-label',up?name:'底片 '+(i+1))
  })
  if(!g.result)info.textContent='已配 '+g.found.size/2+' / 6　还剩 '+g.left+' 回合'
 }
 function drawBeach(){
  cells.forEach((b,i)=>{
   const n=g.clues.get(i)
   b.className=n===0?'shell':n?'dug':possible(g,i)?'sand':'excluded'
   if(i===g.shell&&(g.result||n===0)){b.className='shell';b.innerHTML=art(shell)}
   else b.textContent=n||''
   b.setAttribute('aria-label',(i+1)+' 号 · '+(n??(possible(g,i)?'可挖':'已排除')))
  })
  if(!g.result)info.textContent='剩余 '+g.left+' 铲　·　还有 '+cells.filter(b=>b.className==='sand').length+' 个可能位置'
 }
 function drawRhythm(){
  let mark='准备'
  g.beats.forEach(({t,mark:m},i)=>{
   const x=20+(t-elapsed)*.06
   const b=cells[i]
   b.hidden=x<0||x>100||!!m
   if(!b.hidden)b.style.left=x+'%'
   if(m)mark=m
  })
  const text=mark+'　命中 '+g.hits+' / 12　正中 '+g.perfect
  if(info.textContent!==text)info.textContent=text
 }
 function strike(){
  if(!g||id!=='zhou'||g.result||paused)return
  // Same clock as the moving marker. No per-beat timers survive the modal.
  beat(g,elapsed,true)
  if(!state.muted)sound.drum()
  drawRhythm()
 }
 function select(i){
  if(!g||g.result||paused||due||i<0||!cells[i])return
  cursor=i
  if(id==='dou'){
   if(g.turn!==1||g.board[i])return
   if(i===preview)stone(i)
   else{preview=i;drawStones()}
  }else if(id==='linwan'){
   if(g.found.has(i)||g.open.includes(i))return
   const result=flip(g,i)
   sound.click('flip')
   if(g.open.length===2)due=elapsed+850
   if(result)done(result,(11-g.left)+' 回合配齐 '+g.found.size/2+' 对')
   drawAlbum()
  }else if(id==='hai'&&possible(g,i)){
   const result=dig(g,i)
   sound.click('dig')
   if(result)done(result,'彩贝在第 '+(Math.floor(g.shell/beachSize)+1)+' 行第 '+(g.shell%beachSize+1)+' 列')
   drawBeach()
  }
 }
 function frame(now){
  if(!g||g.result||paused)return
  if(last!==null)elapsed+=Math.min(100,Math.max(0,now-last))
  last=now
  if(id==='zhou'){
   const result=beat(g,elapsed)
   drawRhythm()
   if(result)done(result,'命中 '+g.hits+' / 12')
  }else if(due&&elapsed>=due){
   due=0
   if(id==='dou')stone(reply(g.board,g.level))
   else{g.open=[];drawAlbum()}
  }
 }
 function press(code){
  if(['Escape','KeyQ','KeyM','KeyE','KeyB'].includes(code)){exit();return}
  const enter=code==='Enter'||code==='Space'
  if(paused){if(enter)resume();return}
  if(!g||g.result){
   if(code==='Digit2')buttons[1]?.click()
   if(code==='Digit1'||code==='Enter'||code==='Space'&&!g)buttons[0]?.click()
   return
  }
  if(id==='zhou'){if(enter)strike();return}
  if(due)return
  const w=id==='dou'?side:id==='hai'?beachSize:4
  const step={ArrowDown:w,ArrowUp:-w,ArrowRight:1,ArrowLeft:-1}[code]
  if(step){
   cursor=(cursor+step+cells.length)%cells.length
   if(id==='dou'){preview=g.board[cursor]?-1:cursor;drawStones()}
   cells[cursor].focus({preventScroll:true})
  }else if(enter){
   if(id==='dou'&&preview===-1&&!g.board[cursor])preview=cursor
   select(cursor)
  }
 }
 return {open,frame,press,get active(){return !!host}}
}
