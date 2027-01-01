import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {activityPoints} from './islandLife.js'
import {recordings,pleas} from './voiceLibrary.js'
import {registers,castKey} from './voiceCast.js'
import {surrenderLines,pleaOptions} from './surrender.js'
import {counterCues} from './voiceCues.js'

const roles={cook:'摊主',shop:'店员',local:'街坊',buy:'顾客',patrol:'巡逻',rider:'骑手',story:'故事',pier:'码头',visitor:'游客',vendor:'店主',keeper:'守塔人',sailor:'水手',angler:'钓友'}
const age={adult:'成年',elder:'老年',young:'青年',child:'儿童'}
const show=c=>c+' '+(registers[c][0]==='male'?'男':'女')+age[registers[c][1]]
const digits=n=>String(n).padStart(2,'0')
const read=f=>JSON.parse(readFileSync(f,'utf8'))
const contracts={chen:'O',zhou:'O',dou:'C',hai:'F',linwan:'G',ajie:'Y',rider:'M',patrol:'M',angler:'M',visitor:'F',tea:'G',grill:'M',cook:'F',sales:'M',clerk:'F'}
export function audit(p){
 const c=p.cast
 const model=p.actor.model.name.replace(/^Rocketbox_/,'')
 const gender=model.includes('Female')?'female':'male'
 const ageGroup=model.includes('_Child_')?'child':p.storyId==='chen'||p.storyId==='zhou'?'elder':
   ['ajie','linwan'].includes(p.storyId)||c.role==='tea'?'young':'adult'
 assert.equal(c.model,model,p.name)
 assert.equal(c.gender,gender,p.name)
 assert.equal(p.voice,gender==='female'?'Yaoyao':'Kangkang',p.name)
 assert.equal(p.ageGroup,ageGroup,p.name)
 assert.deepEqual(registers[c.code].slice(0,2),[gender,ageGroup],p.name)
 if(contracts[c.role])assert.equal(c.code,contracts[c.role],p.name)
 if(p.job==='patrol'||p.courier)assert.equal(gender,'male')
 if(p.storyDef)assert.equal(c.code,contracts[p.storyDef.id])
 assert.ok(c.body&&p.actor.root.scale.x>0)
}
export function snapshot({world,state}){
 const actors=[...world.people,...world.extras]
 const mobile=world.people.filter(p=>p.islander).length===6
 const bank=read('../cast-voices.json'),freq=read('../voice-render/measured.json')
 const rows=[],cooks=[],slots=[],special=[]
 assert.equal(world.vendors.size,58)
 assert.equal(world.doors.length,61)
 assert.equal(world.stalls.length,75)
 const count={}
 for(const p of actors){
   audit(p)
   const c=p.cast,site=p.site
   const key=(p.post?p.job==='pier'?'港':'巡':'街')+p.i
   const job=p.islander?'岛上轮值':p.storyDef?.role||roles[p.job]||'行人'
   const tag=site?(site.id!=null?'摊'+(site.id+1):'店'+(world.doors.indexOf(site)+1))+' '+site.name.trim().replace(/\s+/g,' '):''
   const extra=p.post||p.storyDef||p.courier
   const options=p.gameOnly?[]:pleaOptions(p,world)
   if(!p.gameOnly)assert.ok(options.length,key)
   if(p.job==='patrol'&&!options.includes(19))options.push(19)
   if(p.job==='pier'&&p.i===6)options.push(20)
   for(const n of options)assert.ok(bank[castKey(p,surrenderLines[n].id)],key+' #'+n)
   const orders=site&&p.job!=='buy'?counterCues(site).filter(id=>recordings[id][0].includes(c.code)):[]
   const name=p.name.split(' · ')[0]
   const line='| '+[key,p.islander?'动态槽位':name,job+' '+tag,c.model,c.body,show(c.code),p.pitch.toFixed(3),orders.join('、')||'—',options.map(digits).join('、')||'—'].join(' | ')+' |'
   ;(p.job==='cook'?cooks:p.islander?slots:extra?special:rows).push(line)
   count[c.code]=(count[c.code]||0)+1
 }
 assert.equal(cooks.length,58)
 assert.equal(special.length,20)
 assert.ok([6,9].includes(slots.length))
 assert.equal(rows.length,88)
 const data=[]
 for(const [id,[codes,role,words]] of Object.entries(recordings)){
   data.push([id,role,codes,words])
 }
 const names=['','摊主','摊主','摊主','煎饼摊','冰粉摊','路人','路人、游客','路人','夜市食客','路人、游客','老街坊','老陈','老街坊','阿杰','林晚','青年','青年','巡逻员','巡逻员（附近有市民）','码头游客 6（日间英文）']
 for(let i=1;i<=20;i++)data.push(['surrender-'+digits(i),names[i],pleas[i],surrenderLines[i].text])
 assert.equal(data.length,80)
 const mapped=data.map(([id,role,codes,text])=>{
   const takes=Array.from(codes,c=>{
     const key=c+'/voice-'+id
     assert.ok(bank[key]&&freq[key],key)
     const [before,after]=freq[key]
     return c+' '+before+'→'+after
   })
   return '| voice-'+id+' | '+role+' | '+takes.join('、')+' | '+text+' |'
 })
 const table=(label,list)=>'## '+label+'（'+list.length+'）\n\n| 实例 | 称呼 | 身份及摊店 | 实际模型 | 体型 | 声部 | 倍率 | 专属叫卖候选 | 求饶编号 |\n|---|---|---|---|---|---|---:|---|---|\n'+list.join('\n')+'\n'
 const legend=Object.entries(registers).map(([k,[,,target]])=>show(k)+'（目标 '+target+' Hz）').join('，')
 const doc=`# 建设路夜市 · 第七阶段声形对照

运行 \`node build.cjs --stage7-voice --check\`，再运行 \`CONTROL_CHECK=../stage7-voice-check.html node game_smoke.mjs --check --voice-roster --desktop\` 重建。本表从游戏实例读取模型、体型、职业和分柜结果。街号为人物索引，店、摊号对应 SHOP-CATALOG.md。

固定 ${actors.length-slots.length} 人，另有 ${slots.length} 个动态槽位。紧凑档使用前 6 个。原有 61 店、75 摊、58 摊主。无人值守的柜台按店种使用离画店员，已有真人的柜台绑定同一人。无专属叫卖时保留原菜单文案及同声部交互对白。小游戏专属角色沿用免战规则。岛上与码头不说仅适合夜市的求饶词。

${legend}。成年互动别名 Kangkang、Yaoyao 的原文件逐对相同。用同一身份码选择重新处理的本地音轨，体型倍率仅作小幅变化。下表为离线自相关估计的原声→处理后基频中位数（Hz），不含个体倍率。年龄为角色设定，音高不能证明人耳对性别或年龄的判断。老年角色使用成人骨架、灰发和调整后的姿势。无联网合成。

${table('摊主',cooks)}
${table('街坊、行人、顾客与店员',rows)}
${table('骑手、故事、小游戏、巡逻与码头',special)}
${table('西礁岛复用槽',slots)}
## 岛上 ${activityPoints.length} 个活动点

同一时刻每个点只占一个槽，职业按点位更新。角色音色跟随当前模型，换点中断旧对白。以下按运行时顺序编号。

${activityPoints.map((q,i)=>(i+1)+' '+roles[q.role]).join('、')}

## 60 条场景录音与 20 条求饶

角色码和文件名组成内嵌音轨键。求饶采用设计稿短字幕，英语提供翻译。奶茶 01 只保留“新品上市”，避免承诺菜单没有的半价优惠。20 号仅限白天，19 号须有可见市民。录音经过本地转码，使用原有两路短音频解码队列和 24/32 MiB 缓存。

| 原文件名（省略 .mp3） | 触发身份 | 声部与实测 Hz | 气泡 |
|---|---|---|---|
${mapped.join('\n')}
`
 if(!mobile)writeFileSync('VOICE-CAST.md',doc)
 console.log('Verified',actors.length,'actors',count,activityPoints.length,'island points',data.length,'recordings')
}
