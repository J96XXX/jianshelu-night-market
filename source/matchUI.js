import {captureTouch} from './pad.js'
import {Runback,networkLine,summary,seatName} from './roomParty.js'
import {Vector3} from 'three'
import { CAR_REACH } from './minigames.js'
import { Match, DEFAULT_RELAY, award } from './match.js'
import { normalizeRoom } from './protocol.js'
import { matchRenderer } from './matchScene.js'
import { offsetX,offsetZ } from './crossing.js'

export const venues={
  bomb:{x:0,z:-177,title:'击鼓传炸弹',rule:'六人围圈，接弹后传给相邻玩家。引线不会重置，爆炸淘汰，留到最后获胜。',keys:'A / D 或 ← → 选择方向，接弹 0.3 秒后传。空格隔位飞传一次，默认向右，剩两人禁用'},
  bridge:{x:offsetX+2,z:offsetZ+19,title:'贪婪独木桥',rule:'30 秒内过桥，先到名次高。推开身边对手，沿途每枚金币多奖 ¥2，落水清零。',keys:'WASD 或方向键移动，空格推最近的人。按住后退再推可反弹 0.4 秒，共用 1.2 秒冷却'},
  cars:{x:offsetX-41,z:offsetZ-32,title:'躲避滚落汽车',rule:'三条车道，先登顶者胜。撞车减速并扣一颗心，三颗耗尽出局。',keys:'自动上坡，A / D 或 ← → 换道，按住 W 或 ↑ 冲刺。空格抢同道前方 5 米内对手的风，自己加速，对方减速'}
}
const results={last:'最后幸存',exploded:'炸弹爆炸',water:'落水',crossed:'成功过桥',timeout:'超时',crash:'体力耗尽',summit:'成功登顶'}
const errors={unconfigured:'请先填写中继地址，或选择单人开局',unsupported:'浏览器不支持联机',unavailable:'中继连接失败',invalid:'协议不兼容，请确认游戏与中继版本',missing:'找不到房间，请核对房间码或等房主重连',playing:'该房间正在比赛，请等下一局',busy:'中继当前满员',full:'房间已满',taken:'房间码被占用，请重试',replaced:'座位已在其他连接恢复',quota:'中继今日额度已用完',paused:'中继已暂停',rate:'消息过快，连接已关闭',expired:'重连席位已过期',dissolved:'房主已离开，房间解散',disconnected:'网络连接中断',closed:'连接已关闭'}
const faces={hi:'👋',cheer:'👏',laugh:'😄',wow:'😮',gg:'🤝',sad:'😢'}
const keymap={KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyW:'up',ArrowUp:'up',KeyS:'back',ArrowDown:'back',Space:'push'}
const lookup=k=>document.getElementById('nm'+k)
function write(k,value){const el=lookup(k);if(el.textContent!==value)el.textContent=value}

export function nightGames({city,modal,state,sound,hud,query,move,canPlay,menu}){
  const root=document.getElementById('nightMatch')
  const view=matchRenderer(city,[...lookup('Tags').children])
  const picks=[...lookup('Games').querySelectorAll('button')]
  const pads=[...lookup('Pads').querySelectorAll('button')]
  const down=new Map(),button=lookup('Open')
  let edgeOwner,pushOwner
  const flyLeft=pads.find(p=>p.dataset.move==='back')
  const special=pads.find(p=>p.dataset.move==='push')
  let missUntil=0
  const log=[]
  const crowns=new Map(),votes=new Runback(),ready=votes.ready
  const tags=[...lookup('Tags').children],bubbles=new Map()
  let nextUpdate=0,tip='',tipUntil=0,copyUntil=0
  const invitation=()=> '再战一局「'+venues[selected].title+'」？ · 第 '+(room.match+1)+' 局'
  let rounds=0
  let selected='bomb',near='',room,opened=false,inGame=false,reward='',last,stamp,lastDraw,paint=0,logUntil=0,round=-1
  const demo=query.get('matchtest')
  let pending=demo==='1'||Object.hasOwn(venues,demo)
  const marker=lookup('Marker'),point=new Vector3()
  let hovered=''
  marker.onclick=()=>{if(hovered)open(hovered)}
  const storeKey='jl.minigames.relay'
  let endpoint=''
  try{endpoint=localStorage.getItem(storeKey)||''}catch{}
  lookup('Endpoint').value=query.get('relay')||endpoint||(DEFAULT_RELAY.endsWith('.invalid')?'':DEFAULT_RELAY)
  const tell=text=>write('Notice',text)
  function entry(){
    const p=state.player
    let place='',candidate=''
    for(const k in venues){
      const v=venues[k]
      if(Math.abs(p.x-v.x)<17&&Math.abs(p.z-v.z)<17)candidate=k
      if(Math.abs(p.x-v.x)<3&&Math.abs(p.z-v.z)<3){place=k;break}
    }
    if(near!==place){
      near=place
      button.classList.toggle('near',!!near)
      write('Open',near?venues[near].title+' · U':'真人对局 · U')
    }
    const hide=!canPlay()
    hovered=''
    if(!hide&&candidate){
      const v=venues[candidate]
      point.set(v.x,p.y+2.15,v.z).project(city.camera)
      if(Math.abs(point.x)<.8&&Math.abs(point.y)<.61&&Math.abs(point.z)<1){
        hovered=candidate
        write('Marker',v.title+'　'+(place?'U':'· '+Math.round(Math.hypot(v.x-p.x,v.z-p.z))+' m'))
        marker.style.left=(50+50*point.x)+'%'
        marker.style.top=(50-50*point.y)+'%'
      }
    }
    if(marker.hidden===!!hovered)marker.hidden=!hovered
    if(button.hidden!==hide)button.hidden=hide
    if(pending&&!hide){
      pending=false
      if(venues[demo])move(venues[demo].x,venues[demo].z,0)
      if(!query.has('site')){
        open(venues[demo]?demo:'bomb')
        if(query.get('play')==='1')solo()
      }
    }
  }
  function open(kind){
    if(opened||!canPlay()){if(!opened)hud.toast('请先回到可自由步行状态');return}
    selected=kind||near||selected
    opened=true
    sound.wake()
    modal(true)
    root.hidden=false
    stamp=null
    tell('空位由电脑补齐　·　有奖金时另赠背包零件')
    render()
  }
  function clearInput(){
    down.clear()
    edgeOwner=pushOwner=undefined
    room?.releaseLocal()
    for(const b of pads)b.classList.remove('pressed')
  }
  function leave(msg=''){
    const old=room
    room=null
    old?.close()
    round=-1
    reward=''
    crowns.clear()
    votes.reset()
    rounds=0
    nextUpdate=tipUntil=copyUntil=logUntil=0
    clearBubbles()
    write('Copy','复制房号')
    write('History','')
    log.length=0
    write('Log','')
    hideTalk()
    lookup('Text').value=''
    clearInput()
    tell(msg)
    render()
  }
  function exit(){
    leave()
    view.clear()
    opened=false
    root.hidden=true
    modal(false)
  }
  function connect(mode){
    if(room)return
    const solo=mode==='solo',url=lookup('Endpoint').value.trim()
    if(!solo&&!url){
      lookup('Config').open=true
      tell(errors.unconfigured)
      lookup('Endpoint').focus()
      return
    }
    if(mode==='join'){
      lookup('Code').value=lookup('Code').value.replace(/[\s-]/g,'').toUpperCase()
      try{normalizeRoom(lookup('Code').value)}catch{tell('输入 6 位房间码，字母不含 I、O，数字用 2–9');return}
    }
    let r
    try{
      r=new Match({kind:selected,endpoint:solo?'':url,onResult:res=>{
        if(r!==room)return
        const lit=state.festival?.match(r.kind,res)
        reward=award(state,res)+(lit?' · 点亮一灯':'')
        if(!r.solo){
          rounds++
          for(const id of crowns.keys())if(!r.seats.includes(id))crowns.delete(id)
          r.seats.forEach((id,i)=>{
            if(r.view.actors[i][10]?.[1]===1)crowns.set(id,(crowns.get(id)||0)+1)
          })
        }
        sound.note(res[2]?660:248,res[2]?1040:112,.26,.15)
      },onChange:e=>{
        if(r!==room)return
        selected=r.kind
        votes.refresh(r,e)
        if(e.status==='reconnecting'||r.frozen){
          clearInput()
          hideTalk()
        }
        if(e.status==='offline'||e.reason==='playing'||e.reason==='dissolved'){
          leave((errors[e.reason]||'连接结束')+'　·　可单人开局')
          return
        }
        if(e.status==='online')try{localStorage.setItem(storeKey,r.net.endpoint)}catch{}
        render()
      },onSocial:e=>message(e)})
    }catch{tell('中继地址应以 wss:// 开头，本机可用 ws://localhost');return}
    room=r
    reward=''
    clearInput()
    if(solo)r.start(undefined,true)
    else if(mode==='create')r.net.host()
    else r.net.join(lookup('Code').value)
  }
  function solo(){if(!room)connect('solo')}
  function render(){
    const m=room,v=m?.view,live=!!m&&!m.solo,running=!!v,finished=v?.phase==='finished'
    const owner=m?.host,able=owner&&m.online&&m.seats.length>1
    if(running&&(!inGame||round!==m.match)){
      if(!finished)reward=''
      votes.reset()
      clearBubbles()
      hideTalk()
      round=m.match
      m.lastPass=null
      missUntil=0
      last=null
      clearInput()
      view.prepare(selected)
      paint=0
      const bomb=selected==='bomb',bridge=selected==='bridge'
      for(const p of pads){
        const k=p.dataset.move
        p.hidden=k==='back'&&!bridge&&!bomb||k==='up'&&bomb
        p.textContent=({left:bomb?'◀ 左邻':'◀',right:bomb?'右邻 ▶':'▶',up:bridge?'▲ 前进':'▲ 冲刺',back:bomb?'左飞':'▼',push:bomb?'右飞':bridge?'推人':'抢风'})[k]
      }
      write('Title',venues[selected].title)
      write('Rule',bomb?'左右传 · 左飞 / 右飞隔位一次':bridge?'空格推 · 后退＋推反弹':'左右换道 · ↑ 冲刺 · 空格抢风')
    }
    if(!running&&inGame){
      clearBubbles()
      hideTalk()
      clearInput()
      view.clear()
    }
    inGame=running
    root.classList.toggle('active',running)
    lookup('Lobby').hidden=running
    lookup('Layer').hidden=!running
    lookup('Pads').hidden=finished
    lookup('Result').hidden=!finished
    lookup('Offline').hidden=live
    root.classList.toggle('scored',finished)
    lookup('Room').hidden=!live
    lookup('Link').hidden=!live
    lookup('Seats').hidden=!live||running||!m?.online
    lookup('Social').hidden=!live||!m?.online
    write('Exit',live&&owner?'解散 ×':'退出 ×')
    if(live){
      write('RoomNo',m.net.room||'')
      write('Link',networkLine(m))
      lookup('Copy').disabled=!m.online
      if(!running&&m.online){
        const seats=lookup('Seats')
        seats.replaceChildren()
        for(let i=0;i<4;i++){
          const el=document.createElement('span'),id=m.seats[i]
          if(id){
            el.className=i===m.me?'mine':'taken'
            el.textContent=seatName(m,i)+(i===m.me&&!i?' · 房主':'')
          }else el.textContent=(i+1)+' · 空位'
          seats.append(el)
        }
      }
      write('People',m.online?'真人 '+(1+m.net.peers.size)+' / 4　·　'+(owner?'房主':m.me<0?'正在分座':'玩家 '+(m.me+1)):'连接中…')
      lookup('Go').disabled=!able
      lookup('Go').hidden=!owner
      write('Leave',owner?'解散房间':'离开')
      tell(!m.online?(m.net.status==='reconnecting'?'正在断线重连…':'正在连接中继…'):m.frozen?'同步完成后自动恢复':owner?(able?'选择项目后开局，其余座位由电脑补齐':'分享房间码，至少 2 名真人开局'):'由房主选项目并开局')
    }
    if(!running){
      for(const b of picks){
        b.disabled=live&&!owner
        b.setAttribute('aria-pressed',String(b.dataset.kind===selected))
      }
      write('Goal',venues[selected].rule)
      write('Keys',venues[selected].keys)
      return
    }
    if(finished){
      clearInput()
      if(!lookup('Talk').hidden)write('Call','好局！')
      const res=v.actors[m.me][10]
      write('FinishTitle',venues[selected].title+'　/　'+(live?'第 '+m.match+' 局':'本局成绩')+' · '+(v.elapsed/1000).toFixed(1)+' 秒')
      write('Rank',res?(res[1]===1?'冠军':res[1]?'第 '+res[1]+' 名':results[res[0]]):'对局结束')
      write('Prize',reward+(m.frozen?'　· 等待重连':''))
      const board=lookup('Board')
      board.replaceChildren()
      const order=v.actors.map((a,i)=>i).sort((i,j)=>(v.actors[i][10]?.[1]||9)-(v.actors[j][10]?.[1]||9))
      for(const i of order){
        const a=v.actors[i],r=a[10],row=document.createElement('div')
        row.textContent=seatName(m,i)+(a[2]&&i<m.seats.length?' · 托管':'')
        if(i===m.me)row.className='mine'
        const score=document.createElement('b')
        score.textContent=r?results[r[0]]+(r[1]?' · 第 '+r[1]+' 名':''):'仍在场'
        const detail=document.createElement('small')
        detail.textContent=summary(selected,a)
        row.append(score,detail);board.append(row)
      }
      lookup('Series').hidden=!live
      lookup('Rematch').hidden=!live
      const invited=ready.has(m.net.id)
      lookup('Votes').hidden=!live
      if(live)write('Votes',m.seats.map((id,i)=>(i+1)+' 号 '+(
        !m.online?'同步中':i!==m.me&&!m.net.peers.has(id)?'离线':ready.has(id)?'✓ 应战':'待定')).join('　'))
      lookup('Rematch').disabled=invited||!votes.canInvite(m)
      write('Rematch',owner&&m.confirmed!==m.match?'成绩同步中':(invited?'已应战':ready.size?'应战':'约再战')+' '+ready.size+'/'+m.seats.length)
      if(live)write('Series','本房 '+m.match+' 局 · '+(rounds<m.match?'参与 '+rounds+' 局 · ':'')+'同场冠军数　'+m.seats.map((id,i)=>
        (i===m.me?'我':(i+1)+'号')+' ×'+(crowns.get(id)||0)).join('　'))
      lookup('Again').hidden=live&&!m.canReplay(ready)
      write('Again',live?'原班再战':'再来一局')
      if(live&&!m.present&&!m.frozen)write('Votes',lookup('Votes').textContent+' · 等人回房')
      write('Return',live&&!owner?'等待房主返回大厅':m.returning?'正在同步结算…':'返回大厅')
      lookup('Return').disabled=live&&!owner||m.returning
    }
  }
  function clearBubbles(){
    for(const tag of bubbles.keys())tag.removeAttribute('data-mood')
    bubbles.clear()
  }
  function hint(text){
    tip=text
    tipUntil=performance.now()+1600
    if(lookup('Talk').hidden){
      logUntil=tipUntil
      write('Log',text)
    }else write('Hint',text)
  }
  function history(){
    const box=lookup('History')
    write('History',log.join('\n')||'本房消息只在本次停留期间可见')
    box.scrollTop=box.scrollHeight
  }
  function message(e){
    const i=room.seats.indexOf(e.id)
    if(room.view?.phase==='finished'&&e.type==='chat'&&e.text===invitation()){
      if(!votes.receive(room,e.id))return
      render()
    }
    const author=e.id===room.net.id?'我':seatName(room,i)
    log.push(author+'　'+(e.type==='chat'?e.text:faces[e.name]))
    if(log.length>16)log.shift()
    const now=performance.now()
    logUntil=now+4200
    write('Log',log.slice(-2).join('\n'))
    const notice=lookup('Log')
    notice.scrollTop=notice.scrollHeight
    if(!lookup('Talk').hidden)history()
    if(e.type==='emote'&&i>=0&&room.view?.phase==='playing'){
      const tag=tags[i]
      tag.setAttribute('data-mood',faces[e.name])
      bubbles.set(tag,now+1800)
    }
  }
  function hideTalk(){
    lookup('Talk').hidden=true
    lookup('Chat').setAttribute('aria-expanded','false')
    write('Chat','聊天 / 表情')
    lookup('Text').blur()
  }
  function send(face,quick){
    if(!room?.online)return
    const text=quick??lookup('Text').value.trim()
    if(!face&&!text)return hint('先写一句话吧')
    if(!face&&text===invitation()&&!votes.canInvite(room))return hint('请在同步成绩后再邀')
    if(face?room.net.emote(face):room.net.chat(text)){
      message({id:room.net.id,type:face?'emote':'chat',name:face,text})
      if(!face&&!quick)lookup('Text').value=''
      hideTalk()
    }else hint(room.net.cooldown?'稍等一下再发':'未发送，请检查网络或文字')
  }
  lookup('Rematch').onclick=()=>{
    if(!votes.canInvite(room)||ready.has(room.net.id))return
    const text=invitation()
    if(!room.net.chat(text))return hint('稍后再邀')
    message({id:room.net.id,type:'chat',text})
  }
  lookup('Copy').onclick=async()=>{
    const r=room
    if(!r?.online)return
    try{
      await navigator.clipboard.writeText(r.net.room)
      if(room===r){write('Copy','已复制');copyUntil=performance.now()+1800}
    }catch{
      if(room===r)tell('长按或选中房号 '+r.net.room+' 复制，发给朋友即可加入')
    }
  }
  function chat(keyboard=false){
    if(!room?.online||room.solo)return
    clearInput()
    if(!lookup('Talk').hidden)return hideTalk()
    lookup('Talk').hidden=false
    lookup('Chat').setAttribute('aria-expanded','true')
    write('Chat','收起聊天')
    write('Call',!inGame?'可以开局啦':room.view.phase==='finished'?'好局！':({bomb:'传给我！',bridge:'小心落水！',cars:'快换道！'})[selected])
    tipUntil=nextUpdate=0
    history()
    if(keyboard)lookup('Text').focus()
  }
  for(const k of ['Call','Reply','Good'])lookup(k).onclick=()=>send(null,lookup(k).textContent)
  function input(id,k){
    if(!inGame||room.frozen||room.view.phase==='finished'||!lookup('Talk').hidden)return
    if(k&&room.view.actors[room.me]?.[10])return
    if(selected==='bomb'&&(k==='push'||k==='back')&&special?.disabled)return
    const c=room.local
    if(k){
      if(down.has(id))return
      down.set(id,k)
      if(k==='push'||selected==='bomb'&&k==='back'){
        if(selected==='bomb'&&(k==='back'||typeof id==='number')){
          c.edge=k==='back'?-1:1
          edgeOwner=id
        }
        if(!c.push)pushOwner=id
        room.push()
        if(selected==='cars')missUntil=room.view.elapsed+540
      }
      if(k==='left'||k==='right'){c.edge=k==='left'?-1:1;edgeOwner=id}
    }else down.delete(id)
    const held=new Set(down.values())
    c.x=+held.has('right')-held.has('left')
    c.z=+held.has('up')-held.has('back')
    for(const p of pads)p.classList.toggle('pressed',held.has(p.dataset.move))
  }
  function key(e,isDown){
    if(!opened)return false
    if(e.isComposing||e.keyCode===229)return true
    const k=e.code
    if(e.target?.tagName==='INPUT'){
      if(isDown&&k==='Escape'){
        e.target.blur()
        hideTalk()
      }else if(isDown&&k==='Enter'&&!e.repeat){
        if(e.target===lookup('Text'))send()
        else if(e.target===lookup('Code'))connect('join')
        else e.target.blur()
      }
      return true
    }
    if(k==='Tab')return true
    if(k==='Enter'&&e.target?.tagName==='BUTTON'&&root.contains(e.target)&&(!inGame||!lookup('Talk').hidden||!lookup('Result').hidden))return true
    e.preventDefault()
    if(e.repeat)return true
    if(k==='Escape'&&isDown){if(!lookup('Talk').hidden)chat();else exit()}
    else if(k==='Enter'&&isDown)chat(true)
    else if(keymap[k])input(k,isDown?keymap[k]:null)
    return true
  }
  function frame(now){
    const ms=stamp===null?0:Math.max(0,now-stamp)
    stamp=now
    const wall=performance.now()
    if(logUntil&&wall>logUntil){logUntil=0;write('Log','')}
    if(copyUntil&&wall>copyUntil){copyUntil=0;write('Copy','复制房号')}
    if(bubbles.size)for(const [tag,until] of bubbles)if(wall>=until){
      tag.removeAttribute('data-mood')
      bubbles.delete(tag)
    }
    const m=room
    if(!m)return
    const frozen=m.frozen
    m.tick(ms)
    if(room===m&&frozen!==m.frozen){
      if(m.frozen){clearInput();hideTalk()}
      render()
    }
    if(room===m&&!m.solo&&now>=nextUpdate){
      nextUpdate=now+150
      write('Link',networkLine(m))
      if(votes.pending)votes.repeat(m,invitation())
      if(!lookup('Talk').hidden){
        const wait=m.net.cooldown
        write('Hint',m.net.awaitingChat?'等待中继回执…':wait?'间隔 '+(wait/1000).toFixed(1)+' 秒':wall<tipUntil?tip:'最多 80 字 · 仅同房可见')
      }
    }
    if(m!==room||!m.view||m.me<0)return
    if((m.frozen||m.view.actors[m.me][10])&&down.size)clearInput()
    const v=m.view,a=v.actors[m.me],bomb=selected==='bomb',bridge=selected==='bridge'
    const done=v.phase==='finished',count=v.phase==='countdown'
    if(v!==last){
      if(last){
        if(bomb&&last.holder!==v.holder)sound.note(v.holder?210:126,v.holder?70:32,.14,.18,v.holder?'sine':'noise')
        if(bomb&&v.holder&&Math.floor(last.fuse/400)!==Math.floor(v.fuse/400))sound.note(176,55,.1,.14)
        if(a[9]==='wave'&&last.actors[m.me][9]!=='wave')sound.note(324,151,.16,.12,'triangle')
        if(!bridge&&a[8]>last.actors[m.me][8])sound.note(420,970,.19,.12)
        if(last.taken!==v.taken)sound.note(730,1300,.13,.15)
        if(v.waves.at(-1)?.[0]> (last.waves.at(-1)?.[0]||0))sound.note(165,95,.24,.1,'triangle')
        if(v.actors.some((p,i)=>p[3]!==last.actors[i][3]||p[6]<last.actors[i][6]||p[8]>last.actors[i][8]))sound.note(170,50,.23,.2,'noise')
        if(count&&Math.ceil(v.wait/1000)!==Math.ceil(last.wait/1000))sound.note(460,360,.09,.12)
        if(!count&&last.phase==='countdown')sound.note(620,860,.17,.13)
      }
      last=v
      const wave=v.waves.find(w=>w[1]>=a[1]-CAR_REACH)
      const safe=wave?['左','中','右'].filter((_,i)=>!(wave[2]&(1<<i))).join(' / '):''
      const unavailable=bomb&&(v.holder!==m.me+1||v.actors.filter(p=>!p[3]).length<3)
      if(special){
        const disabled=count||!!a[8]||unavailable
        if(special.disabled!==disabled)special.disabled=disabled
        if(bomb&&flyLeft){
          if(flyLeft.disabled!==disabled)flyLeft.disabled=disabled
          if(a[8]&&flyLeft.textContent!=='已用')flyLeft.textContent='已用'
        }
        const label=bomb?(a[8]?'已用':'右飞'):a[8]?(a[8]/1000).toFixed(1)+'s':bridge?(m.local.z<0?'架招':'推人'):'抢风'
        if(special.textContent!==label)special.textContent=label
      }
      write('Stat',bomb?'第 '+Math.max(1,v.round)+' 轮　'+(v.fuse/1000).toFixed(1)+' 秒':bridge?
        Math.max(0,30-Math.floor(v.elapsed/1000))+' 秒　金币 '+a[5]+'　推 '+(a[8]?(a[8]/1000).toFixed(1)+'s':'就绪'):
        '♥ '+a[6]+'　'+Math.floor(a[1])+'/120 m'+(safe?'　安全 '+safe:''))
    }
    if(bomb&&v.holder===m.me+1&&!m.lastPass){
      m.lastPass=true
      for(const [i,d] of [[0,-1],[1,1]]){
        let next=m.me
        for(let j=0;j<6;j++){
          next=(next+d+6)%6
          if(!v.actors[next][3])break
        }
        const text=d<0?'◀ 传 '+(next+1)+' 号':'传 '+(next+1)+' 号 ▶'
        if(pads[i].textContent!==text)pads[i].textContent=text
      }
    }else if(bomb&&v.holder!==m.me+1&&m.lastPass){
      m.lastPass=null
      pads[0].textContent='◀ 左邻'
      pads[1].textContent='右邻 ▶'
    }
    let status=m.frozen?'操作暂停':done?'':count?String(Math.ceil(v.wait/1000)):
      a[10]?results[a[10][0]]+' · 等待本局结算':bomb?(!v.holder?'下一轮准备':v.holder===m.me+1?'轮到你！快传弹':'炸弹在 '+v.holder+' 号手里'):a[7]?'撞车减速！':a[9]==='wave'?(bridge?'架招 · 反弹推力':'被抢风！'):!bridge&&a[9]==='push'?'抢风加速！':v.elapsed<missUntil&&!a[8]?'跟到同道对手身后 5 米内':''
    write('Announce',status)
    lookup('Announce').classList.toggle('count',count&&!m.frozen)
    lookup('Pads').hidden=done||!!a[10]||m.frozen
    // An embed can transiently have no dimensions during a rotation.
    // Preserve the simulation and never project a camera onto a zero area.
    if(innerWidth>0&&innerHeight>0&&(!done||paint===0||!m.drawnEnd)&&(!m.frozen||paint===0||m.heldView!==v)&&now>=paint){
      view.draw(m,Math.min(100,(paint?now-lastDraw:ms)||16),now)
      lastDraw=now
      paint=now+(city.compact?32:15)
      m.drawnEnd=done
      m.heldView=m.frozen?v:null
    }
  }
  for(const pick of picks)pick.onclick=()=>{
    selected=pick.dataset.kind
    room?.choose(selected)
    sound.note(430,660,.07,.07)
    render()
  }
  for(const b of pads){
    b.onpointerdown=e=>{
      e.preventDefault()
      if(captureTouch(b,e.pointerId))input(e.pointerId,b.dataset.move)
    }
    // A successful tap may be shorter than a simulation step. Losing
    // capture after pointerup must not undo that tap or release a new pad.
    b.onpointerup=e=>{
      if(down.get(e.pointerId)===b.dataset.move)input(e.pointerId,null)
    }
    b.onlostpointercapture=b.onpointercancel=e=>{
      const id=e.pointerId
      if(down.get(id)!==b.dataset.move||!room)return
      if(edgeOwner===id)room.local.edge=0
      if(pushOwner===id){room.local.push=false;room.pushZ=null}
      input(id,null)
    }
  }
  for(const b of lookup('Talk').querySelectorAll('[data-face]'))b.onclick=()=>send(b.dataset.face)
  button.onclick=()=>open()
  lookup('Menu').onclick=()=>{menu(false);open()}
  lookup('Exit').onclick=exit
  lookup('Solo').onclick=solo
  lookup('Create').onclick=()=>connect('create')
  lookup('Join').onclick=()=>connect('join')
  lookup('Leave').onclick=()=>leave()
  lookup('Go').onclick=()=>room?.start()
  lookup('Chat').onclick=()=>chat()
  lookup('Send').onclick=()=>send()
  lookup('Again').onclick=()=>{
    if(room?.solo){leave();solo()}
    else if(room?.canReplay(ready)){
      write('Log','')
      room.replay(ready)
    }
  }
  lookup('Return').onclick=()=>{
    if(room?.solo)leave()
    else if(room?.host){room.lobby();if(room.returning)render()}
  }
  addEventListener('resize',()=>{paint=0})
  addEventListener('blur',clearInput)
  addEventListener('pagehide',()=>room?.close())
  document.addEventListener('visibilitychange',()=>{
    stamp=null;paint=0
    clearInput()
    room?.visibilityChanged()
  })
  return {open,entry,frame,key,clearInput,get opened(){return opened}}
}
