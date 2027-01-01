import assert from 'node:assert/strict'
import test from 'node:test'
import {transformSync} from 'esbuild'
import {castStats,prepareLine,chargeLine,castLine,resetLine,strikeLine,tickLine,
  saleValue,rodLift,species,grades,BITE_DURATION,REEL_TIMEOUT} from './anglingRules.js'
import {createAnglingHud} from './anglingHud.js'

function seconds(f,duration,held=false){
  const steps=Math.round(duration*100)
  for(let i=0;i<steps;i++)tickLine(f,.01,held)
}
function go(f,phase){
  for(let i=0;i<700&&f.phase!==phase;i++)tickLine(f,.01)
  assert.equal(f.phase,phase)
}
function hook(roll,weight=.5,seed=.46){
  const samples=[roll,weight,.2,seed,.6]
  const f=castLine('中央栈桥','night',()=>samples.shift())
  go(f,'bite')
  strikeLine(f)
  return f
}

test('charge waits for input, rises, reverses and spans only the verified water ray',()=>{
  const f=prepareLine('西栈桥')
  seconds(f,3)
  assert.equal(f.phase,'ready')
  assert.equal(f.distance,3.5)
  chargeLine(f)
  seconds(f,.9)
  assert.equal(f.grade,1)
  assert.ok(Math.abs(f.distance-5.5)<.001)
  seconds(f,.45)
  assert.equal(f.grade,2)
  assert.ok(Math.abs(f.distance-6.5)<.001)
  const released=castLine(f.spot,'dusk',()=>.35,f.power)
  assert.equal(rodLift(f),rodLift(released))
  seconds(f,1.35)
  assert.equal(f.grade,0)
  assert.ok(Math.abs(f.distance-3.5)<.001)
  go(released,'wait')
  assert.ok(released.power>.99)
  assert.equal(rodLift(released),0)
})

test('normal, silver and perfect cast boundaries fix quality and rounded sale prices',()=>{
  for(const [power,grade] of [[-1,0],[0,0],[.649,0],[.65,1],[.899,1],[.9,2],[1,2],[2,2]]){
    const f=castLine('中央栈桥','day',()=>.5,power)
    assert.ok(f.distance>=3.5&&f.distance<=6.5)
    assert.equal(f.grade,grade)
    assert.equal(f.fish.grade,grade)
    assert.equal(saleValue(f.fish),Math.round(f.fish.basePrice*[1,1.25,1.5][grade]))
  }
  assert.deepEqual(grades,['普通','银星','金星'])
})

test('loot draws are independent of species; perfect casts improve chest odds without multiplying loot prices',()=>{
  const draw=(roll,power)=>{
    const values=[.78,.32,.1,.22,roll,.5]
    return castLine('西栈桥','rain',()=>values.shift(),power).fish
  }
  const fish=draw(.95,0)
  assert.equal(fish.bonus,null)
  assert.equal(draw(.12,.5).bonus.name,'海草')
  for(const [power,boxes] of [[.6,7],[.95,15]]){
    const results=Array.from({length:100},(_,i)=>draw(i/100,power))
    assert.equal(results.filter(f=>f.bonus?.name==='宝箱').length,boxes)
    assert.equal(results.filter(f=>f.bonus?.name==='海草').length,16)
    for(const item of results){
      assert.equal(item.id,fish.id)
      assert.equal(item.kg,fish.kg)
      assert.equal(saleValue(item),item.price+({宝箱:30,海草:3}[item.bonus?.name]||0))
    }
  }
})

test('strike late within the window works; holding without striking never hooks a fish',()=>{
  const f=castLine('西栈桥','rain',()=>.42)
  go(f,'bite')
  seconds(f,BITE_DURATION-.02,true)
  assert.equal(f.phase,'bite')
  strikeLine(f)
  assert.equal(f.phase,'reel')
  resetLine(f,'东栈桥','day',()=>.76)
  assert.equal(f.barY,undefined)
  assert.equal(f.spot,'东栈桥')
  go(f,'bite')
  seconds(f,BITE_DURATION+.02,true)
  strikeLine(f)
  assert.equal(f.phase,'miss')
})

test('hold raises, release sinks, progress strictly follows overlap regardless of button state',()=>{
  const f=hook(.1)
  const initial=f.barY
  seconds(f,.15,true)
  assert.ok(f.barY>initial)
  const peak=f.barY
  seconds(f,.45)
  assert.ok(f.barY<peak)
  let inside=false,outside=false
  for(let i=0;i<480;i++){
    const prev=f.progress
    tickLine(f,1/120,i%160<80)
    const hit=Math.abs(f.barY-f.fishY)<=f.barSize/2
    assert.equal(f.tracking,hit)
    if(hit){inside=true;assert.ok(f.progress>prev)}
    else if(prev>0){outside=true;assert.ok(f.progress<prev)}
  }
  assert.ok(inside&&outside)
})

test('six species have distinct swim, leap and stamina profiles, with bounded targets and bar',()=>{
  const set=new Map()
  for(let i=0;i<100;i++){
    const f=hook(i/100)
    set.set(f.fish.id,f)
  }
  assert.deepEqual([...set.keys()],species.map(s=>s.id))
  for(const key of ['speed','jumpHeight','stamina']){
    const v=[...set.values()].map(f=>f[key])
    assert.ok(v.every((n,i)=>!i||n>v[i-1]),key)
  }
  for(const f of set.values()){
    const ys=[]
    for(let i=0;i<600;i++){
      tickLine(f,.01,i%90<45)
      assert.ok(f.fishY>0&&f.fishY<1)
      assert.ok(f.barY>=f.barSize/2&&f.barY<=1-f.barSize/2)
      ys.push(f.fishY)
    }
    assert.ok(Math.max(...ys)-Math.min(...ys)>.25)
  }
})

test('direct green bar control lands each species under variable frame times',()=>{
  const caught=new Set()
  for(let i=0;i<100;i++){
    const f=hook(i/100,(i%7)/7,((i*31)%100)/100)
    for(let j=0;j<600&&f.phase==='reel';j++){
      tickLine(f,[.034,.09,.018,.055][j%4],f.barY+.14*f.velocity<f.fishY)
    }
    assert.equal(f.phase,'caught',f.fish.id+' '+i)
    caught.add(f.fish.id)
  }
  assert.equal(caught.size,6)
})

test('overpull warns and snaps; idle line expires; result cannot issue another catch',()=>{
  const f=hook(.88)
  seconds(f,1.5,true)
  assert.ok(f.strain>.3&&f.phase==='reel')
  seconds(f,2,true)
  assert.match(f.reason,/崩断/)
  const other=hook(.99)
  seconds(other,REEL_TIMEOUT+.2)
  assert.match(other.reason,/超时/)
  strikeLine(other)
  assert.equal(other.phase,'miss')
})

test('HUD selectors resolve, CSS parses and the drawn marker, zone, progress and receipt use real rule values',()=>{
  const cells=new Map()
  let css
  const node=()=>({
    style:{},dataset:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},removeAttribute(){},
    querySelector(selector){
      const key=selector.slice(1,-1)
      assert.ok(this.innerHTML.includes(key),key)
      const cell=node()
      cells.set(key.split('"')[1],cell)
      return cell
    }
  })
  const cell=k=>cells.get(k)
  globalThis.document={createElement:node,body:{appendChild(){}},head:{appendChild(el){css=el.textContent}},getElementById(){}}
  try{
    const panel=createAnglingHud()
    assert.equal(transformSync(css,{loader:'css'}).warnings.length,0)
    const f=prepareLine('东栈桥')
    chargeLine(f)
    seconds(f,1.29)
    panel.update(f,{})
    assert.match(cell('strength').textContent,/完美/)
    assert.ok(parseFloat(cell('needle').style.left)>90)
    const line=castLine(f.spot,'rain',()=>.04,f.power)
    go(line,'bite')
    panel.update(line,{})
    assert.equal(cell('biteTimer').textContent,'1.65s')
    strikeLine(line)
    seconds(line,.24,true)
    panel.update(line,{})
    assert.equal(cell('target').style.bottom,line.fishY*100+'%')
    assert.equal(cell('zone').style.height,line.barSize*100+'%')
    assert.equal(cell('zone').style.bottom,(line.barY-line.barSize/2)*100+'%')
    assert.equal(cell('progBar').style.transform,'scaleY('+line.progress+')')
    while(line.phase==='reel')tickLine(line,.04,line.barY+.14*line.velocity<line.fishY)
    panel.update(line,{})
    assert.match(cell('quality').textContent,/金星/)
    assert.match(cell('bonus').textContent,/宝箱/)
    assert.equal(cell('fishPrice').textContent,'¥'+saleValue(line.fish))
    line.sold=true
    panel.update(line,{})
    assert.match(cell('bonus').textContent,/已售出/)
    panel.update(null,{})
  }finally{delete globalThis.document}
})

test('short and long casts respect shore clearance, identical charge still earns identical loot and price',()=>{
  for(const min of [3.5,4.3,5.8,6.12]){
    const f=prepareLine('西栈桥',min)
    assert.equal(f.distance,min)
    chargeLine(f)
    let last=min
    for(let i=0;i<135;i++){
      tickLine(f,.01,true)
      assert.ok(f.distance>last&&f.distance<=6.5)
      last=f.distance
      const water=castLine(f.spot,'rain',()=>.08,f.power,min)
      const plain=castLine(f.spot,'rain',()=>.08,f.power)
      assert.equal(f.distance,water.distance)
      assert.equal(f.grade,water.grade)
      assert.deepEqual(water.fish,plain.fish)
    }
    assert.ok(Math.abs(last-6.5)<1e-6)
  }
})

test('static HUD writes are bounded, and consecutive casts cannot inherit a previous perfect badge',()=>{
  let writes=0
  const cells={}
  const node=()=>({
    style:{},dataset:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},removeAttribute(){},
    get textContent(){return this.value},
    set textContent(v){writes++;this.value=v},
    querySelector(selector){
      const key=selector.split('"')[1]
      return cells[key]=node()
    }
  })
  globalThis.document={createElement:node,body:{appendChild(){}},head:{appendChild(){}},getElementById(){}}
  try{
    const panel=createAnglingHud()
    const ready=prepareLine('东栈桥')
    panel.update(ready,{})
    const n=writes
    for(let i=0;i<600;i++)panel.update(ready,{})
    assert.equal(writes,n)
    const first=castLine('东栈桥','rain',()=>.5,.97)
    panel.update(first,{})
    assert.match(cells.statusPill.textContent,/完美/)
    panel.update(null,{})
    const second=castLine('东栈桥','day',()=>.5,.1)
    panel.update(second,{})
    assert.doesNotMatch(cells.statusPill.textContent,/完美/)
    assert.match(cells.footNote.textContent,/普通/)
    go(second,'bite')
    strikeLine(second)
    panel.update(second,{})
    const start=writes
    for(let i=0;i<120;i++)panel.update(second,{})
    assert.equal(writes,start)
  }finally{delete globalThis.document}
})
