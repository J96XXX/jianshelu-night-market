// Two copies of the shipping bundle, independent DOMs, clocks, storage and
// WebSocket clients. Only messages cross workers. Run from work/game.
import {isMainThread,Worker,parentPort,workerData} from 'node:worker_threads'
import {once} from 'node:events'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {road} from './crossing.js'
import {Raycaster} from 'three'
import {matchLoop} from './matchLoop.mjs'

async function boot(parentPort,slot){
  // The generic DOM fixture starts with empty textContent. Seed button
  // captions from this HTML, including localized quick replies.
  for(const [,id,caption] of html.matchAll(/<button[^>]*\bid="(nm\w+)"[^>]*>([^<]*)<\/button>/g)){
    get(id).textContent=caption
  }
  assert.ok(get('nmReply').textContent)
  step(1)
  clickListeners.keydown({code:'KeyU',preventDefault:noop})
  assert.ok(!get('nightMatch').hidden)
  assert.equal(get('nmEndpoint').value,'wss://minigames-relay.prong-jackrabbit.workers.dev')
  globalThis.innerWidth=slot?390:960
  globalThis.innerHeight=slot?844:640
  const sockets=[],out=[],timers=new Map(),el=k=>get('nm'+k)
  let time=100000,counter=0,copy=''
  Object.defineProperty(performance,'now',{value:()=>time})
  Date.now=()=>time
  globalThis.setTimeout=(fn,ms)=>{timers.set(++counter,[time+ms,fn]);return counter}
  globalThis.clearTimeout=i=>timers.delete(i)
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{
    if(slot)throw Error('unavailable')
    copy=t
  }}})
  globalThis.WebSocket=class{
    constructor(url){
      this.readyState=0
      this.key=sockets.push(this)-1
      out.push([this.key,'open',url])
    }
    send(data){out.push([this.key,'data',data])}
    close(){this.readyState=3;out.push([this.key,'close'])}
  }
  const snapshot=()=>{
    const info={copy,frames:draws.length,voteDisabled:!!el('Rematch').disabled,view:!el('Layer').hidden,result:!el('Result').hidden,again:!el('Again').hidden,
      canStart:!el('Go').hidden&&!el('Go').disabled,room:el('RoomNo').textContent,draft:el('Text').value,
      seat:el('Seats').children.map(e=>e.textContent),tags:el('Tags').children.map(e=>e['data-mood']),
      board:el('Board').children.map(row=>[row.textContent,...row.children.map(e=>e.textContent)])}
    for(const k of ['Series','Votes','Prize','Rank','Rematch','Log','History','Notice','Link','Title','Hint','People','Stat','Call'])info[k]=el(k).textContent
    return info
  }
  parentPort.on('message',async ({stamp,events,action,ms,read})=>{
    time=stamp
    for(const [key,k,data] of events){
      const s=sockets[key]
      if(k==='open'){s.readyState=1;s.onopen()}
      if(k==='data')s.onmessage({data})
      if(k==='close'){s.readyState=3;s.onclose({code:data})}
    }
    for(const [id,[until,fn]] of timers)if(time>=until){timers.delete(id);fn()}
    for(const [k,v] of action){
      if(k==='visibility'){
        document.hidden=v
        document.visibilitychange()
      }else if(k==='ime'){
        const target=el('Text')
        target.tagName='INPUT'
        clickListeners.keydown({target,code:'Enter',isComposing:true,preventDefault:noop})
      }else if(k==='face')el('Talk').querySelectorAll().find(e=>e.dataset.face===v).click()
      else if(k==='pick')el('Games').querySelectorAll().find(e=>e.dataset.kind===v).click()
      else if(k==='down'||k==='up')clickListeners['key'+k]({code:v,preventDefault:noop})
      else if(v!==undefined)el(k).value=v
      else el(k).click()
    }
    if(ms)step(ms)
    await Promise.resolve()
    assert.ok(!caught)
    parentPort.postMessage({out:out.splice(0),info:read?snapshot():null})
  })
  parentPort.postMessage('ready')
}

if(!isMainThread){
  // Reuse the project's DOM and renderer instrumentation; load the release
  // code once per worker. No diagnostic window.sim or game-state edits.
  const smoke=fs.readFileSync('game_smoke.mjs','utf8')
  const prefix=smoke.slice(smoke.indexOf('// Execute the actual'),smoke.indexOf('function checkLounge()'))
    // The base smoke shim retains only the last document listener. Real
    // browsers notify the game clock, arcade and match controller together.
    .replace('new Function(code)()',`
      const subscribe=document.addEventListener.bind(document)
      document.addEventListener=(key,fn)=>{
        if(key!=='visibilitychange')return subscribe(key,fn)
        const previous=document[key]
        document[key]=()=>{previous?.();fn()}
      }
      new Function(code)()`)
  const execute=new Function('fs','assert','gunzipSync','road','Raycaster','parentPort','slot',
    'return (async()=>{'+prefix+'\nawait ('+boot.toString()+')(parentPort,slot)})()')
  await execute(fs,assert,gunzipSync,road,Raycaster,parentPort,workerData)
}else{
  const html=process.argv[2]||'../overnight6.html'
  const workers=[],pending=[[],[]],connections=[[],[]],records=[]
  const {WS,relay,flush,stats}=matchLoop()
  let stamp=100000,blockReceipt=false,missed=0
  const send=(i,msg)=>{
    const worker=workers[i],response=once(worker,'message')
    worker.postMessage(msg)
    return response.then(([r])=>r)
  }
  async function sync(ms=0,a=[],b=[],read=false){
    stamp+=ms
    const rows=await Promise.all(workers.map((w,i)=>send(i,{stamp,ms,events:pending[i].splice(0),action:i?b:a,read})))
    rows.forEach(({out},i)=>{
      for(const [key,k,data] of out){
        if(k==='open'){
          const ws=connections[i][key]=new WS(data)
          ws.onopen=()=>pending[i].push([key,'open'])
          ws.onmessage=({data})=>{
            if(blockReceipt&&i===0&&JSON.parse(data).type==='settled'){missed++;return}
            pending[i].push([key,'data',data])
          }
          ws.onclose=({code})=>pending[i].push([key,'close',code])
        }else if(k==='data')connections[i][key].send(data)
        else connections[i][key].close()
      }
    })
    flush()
    return rows.map(x=>x.info)
  }
  const read=()=>sync(0,[],[],true)
  async function run(ms){
    for(let i=0;i<ms;i+=100)await sync(100)
    return read()
  }
  function drop(i){
    relay.webSocketError(connections[i].at(-1).peer)
    flush()
  }
  async function end(kind,n){
    let pair
    for(let j=0;j<45;j++){
      pair=await run(1000)
      if(pair.every(x=>x.result))break
    }
    const [a,b]=pair
    assert.ok(a.result&&b.result,kind)
    assert.equal(a.board.length,kind==='bomb'?6:4)
    assert.deepEqual(a.board.map(r=>r.slice(1)),b.board.map(r=>r.slice(1)))
    for(const x of pair){
      assert.ok(x.Prize)
      assert.match(x.Series,new RegExp('本房 '+n+' 局'))
      if(x===a&&blockReceipt){
        assert.equal(x.voteDisabled,true)
        assert.match(x.Rematch,/成绩同步中/)
      }else assert.match(x.Rematch,/0\/2/)
    }
    records.push({kind,n,scores:a.board,prizes:pair.map(x=>x.Prize)})
    console.log('round',n,kind,a.Rank,b.Rank,'board in sync')
  }
  try{
    Date.now=()=>stamp
    for(const i of [0,1]){
      const w=new Worker(new URL(import.meta.url),{workerData:i,argv:['--ultimate12',html,'--matches']})
      workers.push(w)
      assert.equal((await once(w,'message'))[0],'ready')
      console.log('client',i+1,'ready')
    }
    await sync(0,[['Create']])
    let [a,b]=await run(400)
    const code=a.room
    assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/)
    await sync(0,[['Copy']],[['Code',code.slice(0,3).toLowerCase()+'-'+code.slice(3)],['Join']])
    ;[a,b]=await run(500)
    assert.equal(a.copy,code)
    assert.equal(b.room,code)
    assert.ok(a.canStart&&!b.canStart)
    assert.deepEqual(b.seat,['房主 1','我 2','3 · 空位','4 · 空位'])
    await sync(0,[],[['Copy']])
    assert.match((await read())[1].Notice,/长按/)
    await sync(0,[['Chat'],['Text','<b>桥上见</b>'],['Send']],[['Chat'],['Text','留着草稿'],['Reply']])
    ;[a,b]=await run(200)
    assert.match(b.Log,/<b>桥上见<\/b>/)
    assert.match(a.Log,/收到！/)
    assert.equal(b.draft,'留着草稿')
    await sync(0,[],[['Chat'],['Send']])
    assert.equal((await read())[1].draft,'留着草稿')
    await run(1000)
    await sync(0,[],[['ime']])
    assert.equal((await read())[1].draft,'留着草稿')
    await sync(0,[],[['Send']])
    for(let i=0;i<17;i++){
      await run(1000)
      await sync(0,[['Chat'],['Text','消息'+i],['Send']])
    }
    await sync();await sync(0,[],[['Chat']])
    b=(await read())[1]
    assert.equal(b.History.split('\n').length,16)
    assert.match(b.History,/消息16/)
    assert.doesNotMatch(b.History,/消息0\n/)
    await sync(0,[],[['Chat']])
    console.log('copy, manual copy, formatted join, quick chat, draft, 16-message history OK')
    const ids=connections.map(list=>list[0].peer.data.id)
    let n=0
    for(const kind of ['bomb','bridge','cars']){
      await sync(0,[['pick',kind],['Go']])
      ;[a,b]=await run(3400)
      assert.ok(a.view&&b.view&&a.Title===b.Title)
      await sync(0,[],[['Chat'],['face','sad']])
      ;[a,b]=await run(100)
      assert.equal(a.tags[1],'😢')
      assert.match(a.Log,/😢/)
      drop(1)
      ;[a,b]=await run(100)
      assert.match(b.Link,/重连/)
      ;[a,b]=await run(900)
      assert.equal(connections[1].at(-1).peer.data.id,ids[1])
      drop(0)
      ;[a,b]=await run(100)
      assert.match(b.Link,/房主掉线/)
      ;[a,b]=await run(1000)
      assert.equal(connections[0].at(-1).peer.data.id,ids[0])
      assert.ok(!a.tags.some(Boolean))
      if(kind==='bomb'){
        await sync(0,[['visibility',true]])
        ;[a,b]=await run(2300)
        assert.match(b.Link,/等待房主数据/)
        const frozenCount=b.frames
        for(let j=0;j<40;j++)await sync(1000)
        ;[a,b]=await read()
        assert.equal(b.frames,frozenCount)
        assert.ok(b.view&&!b.result)
        await sync(0,[['visibility',false]])
        ;[a,b]=await run(500)
        assert.ok(b.frames>frozenCount)
        assert.doesNotMatch(b.Link,/等待房主数据/)
        assert.equal(connections[1].at(-1).peer.data.id,ids[1])
        console.log('42.3s background host, guest stays seated, zero extra frozen draws, live resume OK')
      }
      if(kind==='bridge'){
        blockReceipt=true
        await sync(0,[['down','KeyA']],[['down','KeyD']])
      }
      if(kind==='cars')await sync(0,[['down','KeyW']],[['down','KeyD'],['up','KeyD']])
      await end(kind,++n)
      if(kind==='bridge'){
        assert.ok(missed>=1)
        await sync(0,[['Rematch']])
        assert.match((await read())[1].Rematch,/0\/2/)
        blockReceipt=false
        ;[a,b]=await run(900)
        assert.equal(a.voteDisabled,false)
        assert.match(a.Rematch,/0\/2/)
        assert.match(a.Series,/本房 2 局/)
        console.log('terminal receipts suppressed',missed,'rematch locked then recovered, one award OK')
        drop(1);await run(100)
        await sync(0,[['Rematch']]);await run(1400)
        b=(await read())[1]
        assert.match(b.Rematch,/1\/2/)
        await sync(0,[],[['Rematch']])
        ;[a,b]=await run(300)
        assert.ok(a.again&&!b.again)
        assert.match(a.Votes,/✓ 应战.*✓ 应战/)
        await sync(0,[['Again']])
        await run(3400)
        await sync(0,[['down','KeyA']],[['down','KeyD']])
        await end(kind,++n)
        console.log('missed vote recovered, no extra round or prize, replay OK')
      }
      await sync(0,[['Return']])
      ;[a,b]=await run(500)
      assert.ok(!a.view&&!b.view&&a.canStart)
    }
    await sync(0,[['Leave']])
    ;[a,b]=await run(300)
    assert.match(b.Notice,/解散/)
    console.log('two release clients OK',stats)
    if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify({records,stats},null,2))
  }finally{await Promise.all(workers.map(w=>w.terminate()))}
}
