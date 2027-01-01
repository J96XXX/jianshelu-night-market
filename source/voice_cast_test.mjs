import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {castFor,bindCast,castKey,counterRole,registers} from './voiceCast.js'
import {recordings,pleas,takes} from './voiceLibrary.js'
import {audit} from './voiceReport.mjs'
import {cue,counterCues,streetCue} from './voiceCues.js'
import {playbackClock} from './speechMotion.js'
import {createDialogue} from './dialogue.js'
import {sampleBank} from './audioAssets.js'
import {loadCrowdSkinPool} from './crowdSkin.js'
import {doors,stalls,meta} from './catalogReport.mjs'
import {setupTrading} from './trading.js'
import {threaten} from './reactions.js'
import {pleaOptions} from './surrender.js'
const read=f=>readFileSync(f,'utf8')
const bank=JSON.parse(read('../cast-voices.json'))
const fixtures=()=>({stalls,doors,people:meta.staff.map(([x,z,,job],n)=>({x,z,i:45+n,job}))})
function actor(code,index=5){
 const cast=castFor(index,code)
 return {cast,model:{name:'Rocketbox_'+cast.model},root:{scale:new T.Vector3(1,1,1),visible:true}}
}

test('60 original cues, 20 pleas, complete register variants and measured pitch',()=>{
 const original=readdirSync('../audio-samples/voices').filter(s=>s.startsWith('voice-')).sort()
 assert.equal(Object.keys(recordings).length,60)
 assert.equal(pleas.length,21)
 assert.deepEqual([...new Set(takes().map(k=>k.slice(2)+'.mp3'))].sort(),original)
 for(const key of takes())assert.ok(bank[key],key)
 const freq=JSON.parse(read('../voice-render/measured.json'))
 for(const [key,blob] of Object.entries(bank)){
   assert.ok(Buffer.from(blob,'base64').length>1000,key)
   assert.ok(Math.abs(freq[key][1]/registers[key[0]][2]-1)<.135,key)
   if(key.startsWith('F/')&&bank['M/'+key.slice(2)])assert.notEqual(blob,bank['M/'+key.slice(2)])
 }
 assert.equal(new Set(['M','G','Y','O','F'].map(c=>bank[c+'/hello-0'])).size,5)
 assert.equal(cue('greeting',{cast:castFor(11,'patrol')},['kid-01','milktea-01']),undefined)
})

test('reject cross-sex, cross-age, switched model and switched voice before playback',()=>{
 const p=bindCast({name:'老陈',storyId:'chen',storyDef:{id:'chen'},actor:actor('chen')},14,'chen')
 audit(p)
 for(const bad of [{ageGroup:'adult'},{voice:'Yaoyao'},{cast:{...p.cast,code:'F'}},{cast:{...p.cast,code:'M'}}]){
   assert.throws(()=>audit({...p,...bad}))
   assert.throws(()=>castKey({...p,...bad},'hello-0'))
 }
 assert.throws(()=>audit({...p,actor:actor('linwan')}))
 for(const [role,code] of Object.entries({ajie:'Y',chen:'O',zhou:'O',linwan:'G',dou:'C',hai:'F',patrol:'M',rider:'M',tea:'G',grill:'M'}))
   assert.equal(castFor(7,role).code,code)
})

test('real city staff, special dishes, staffless melon stall, milk tea clerk and dual-age pleas',()=>{
 const w=fixtures();w.extras=[];w.clear=()=>true;setupTrading(w)
 assert.equal(w.vendors.size,58)
 const reached=new Set()
 for(const p of w.people){
   const r=counterRole(p.job,p.site,p.i),idx=1+(p.i+1)%19
   p.actor=actor(r,idx);bindCast(p,idx,r);audit(p)
   const pool=pleaOptions(p,w)
   assert.ok(pool.length>=2)
   for(const n of pool)assert.ok(pleas[n].includes(p.cast.code))
   for(const id of [...counterCues(p.site),...counterCues(p.site,true),...counterCues(p.site,false,true)]){
     if(p.job!=='buy'&&recordings[id][0].includes(p.cast.code))reached.add(id)
   }
 }
 assert.equal(w.vendors.get(stalls[1]).cast.code,'M')
 assert.equal(w.clerks.get(doors[37]).cast.code,'G')
 assert.equal(w.vendors.get(stalls[7]).cast.code,'F')
 assert.ok(pleaOptions(w.vendors.get(stalls[0]),w).includes(4))
 assert.ok(pleaOptions(w.vendors.get(stalls[7]),w).includes(5))
 assert.ok(!pleaOptions(w.vendors.get(stalls[1]),w).includes(4))
 assert.deepEqual(counterCues(stalls[58]),['fruit-01'])
 for(const id of ['hawking-01','hawking-02','stirfry-01','stirfry-02','fruit-02','bbq-01','milktea-01','milktea-02'])
   assert.ok(reached.has(id),id)
})

test('embedded speech uses the bounded cache without a network request',async()=>{
 let decoded=0
 const b=sampleBank({async decodeAudioData(bytes){
   assert.ok(Buffer.from(bytes).equals(Buffer.from(bank['M/voice-patrol-01'],'base64')))
   decoded++
   return {length:30000,numberOfChannels:1}
 }},true,()=>false,()=>assert.fail('external recording'),bank)
 const [a,c]=await Promise.all([b.dialogue('M/voice-patrol-01'),b.dialogue('M/voice-patrol-01')])
 assert.equal(a,c);assert.equal(a.length,30000);assert.equal(decoded,1)
 assert.equal(await b.dialogue('F/voice-patrol-01'),undefined)
})

test('nine real skinned templates, wave, mouth, pause, priority, raised hands and caption share one playback clock',async t=>{
 const html=read('../stage7-voice.html')
 const tag=id=>html.split('id="'+id+'">')[1].split('</script>')[0]
 assert.equal(JSON.parse(tag('crowdModels')).length,9)
 assert.deepEqual(JSON.parse(tag('voices')),bank)
 assert.ok(html.includes('voicetest')&&html.includes('tvtest')&&!html.includes('window.sim='))
 assert.ok(Buffer.byteLength(html)<40*1024*1024)
 const elements=new Map()
 globalThis.document={getElementById(id){
   if(id==='portTerrain')return {textContent:tag(id),remove(){}}
   if(!elements.has(id))elements.set(id,{style:{setProperty(){}},classList:{toggle(){}},dataset:{}})
   return elements.get(id)
 }}
 globalThis.innerWidth=820;globalThis.innerHeight=480
 globalThis.Image=class{set src(v){this.width=this.height=1;queueMicrotask(()=>this.onload?.())}}
 T.TextureLoader.prototype.load=()=>new T.Texture()
 const noop=()=>{},canvas=new Proxy({createRadialGradient:()=>({addColorStop:noop}),createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]||noop})
 globalThis.document.createElement=()=>({getContext:()=>canvas})
 globalThis.self=globalThis
 globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
 const anim=JSON.parse(gunzipSync(Buffer.from(tag('heroAnimations'),'base64')))
 const clips=Object.fromEntries(anim.clips.map(a=>[a.name,T.AnimationClip.parse(a)]))
 const pool=await loadCrowdSkinPool({textContent:tag('crowdModels'),remove(){}},clips)
 for(const [i,role] of [[0,''],[1,''],[2,''],[3,''],[4,''],[11,'patrol'],[7,'rider'],[5,'dou'],[6,'cook']]){
   const a=pool.create(i,role)
   assert.equal(a.model.name,'Rocketbox_'+a.cast.model)
   let valid=false
   a.model.traverse(o=>{if(o.morphTargetDictionary?.AK_25_JawOpen!=null)valid=true})
   assert.ok(valid,a.cast.model)
 }
 const a=pool.create(9,'grill'),s=stalls[1]
 const p=bindCast({actor:a,job:'cook',name:'摊主',x:0,z:0,site:s,stall:s},9,'grill')
 const camera=new T.PerspectiveCamera(59,1.7,.01,80)
 camera.position.set(0,1.5,3);camera.updateMatrixWorld()
 const state={player:{x:0,y:0,z:2},time:0,climate:{sky:{hour:19}}}
 const world={people:[p],extras:[],clear:()=>true}
 const events=[],sound={line(id,p,start,end,valid){
   events.push({id,start,end,valid})
   return ()=>end('cancel')
 }}
 const d=state.dialogue=createDialogue(state,world,sound,{x:90,z:15},()=>0)
 const {speechView}=await import('./speech.js')
 const draw=speechView(state,camera)
 const hand=side=>a.model.getObjectByName('Bip01_'+side+'_Hand').getWorldPosition(new T.Vector3())
 const head=()=>a.head.getWorldPosition(new T.Vector3())
 let mesh
 a.model.traverse(o=>{if(o.morphTargetDictionary?.AK_25_JawOpen!=null)mesh=o})
 const jaw=()=>mesh.morphTargetInfluences[mesh.morphTargetDictionary.AK_25_JawOpen]
 const ctx={currentTime:0},pcm=new Float32Array(48000);pcm.fill(.14,0,16000)
 const clock=playbackClock(ctx,{sampleRate:24000,duration:2,getChannelData:()=>pcm},.1,1)
 d.sample(p);draw()
 assert.equal(events[0].id,'M/voice-hawking-01')
 assert.ok(elements.get('speech').hidden);assert.equal(jaw(),0)
 events[0].start(2,clock);draw()
 assert.ok(elements.get('speech').hidden)
 const initial=hand('R')
 ctx.currentTime=.43;draw()
 assert.ok(!elements.get('speech').hidden)
 assert.equal(elements.get('words').textContent,recordings['hawking-01'][2])
 assert.ok(jaw()>.2);assert.ok(hand('R').y>initial.y+.25)
 const raised=hand('R')
 ctx.currentTime=.65;draw()
 assert.ok(hand('R').distanceTo(raised)>.04)
 ctx.currentTime=1.2;draw();assert.equal(jaw(),0)
 d.stop();draw()
 assert.equal(jaw(),0);assert.ok(elements.get('speech').hidden)
 assert.ok(hand('R').distanceTo(initial)<1e-5)
 threaten(p);state.aim=true;state.gun=1
 d.aimed(p);state.time=.25;d.aimed(p)
 const plea=events.at(-1)
 assert.equal(plea.id,'M/voice-surrender-01');assert.ok(plea.valid())
 for(let i=1;i<=40;i++)a.pose(i/60,0,0,false,0,false,0,0,0,{reaction:p.reaction})
 ctx.currentTime=.45;plea.start(2,clock);draw()
 assert.ok(hand('R').y>head().y&&hand('L').y>head().y)
 assert.ok(jaw()>.2);assert.match(elements.get('words').textContent,/两只手/)
 d.stop();draw();assert.equal(jaw(),0)
 assert.ok(elements.get('speech').hidden)
 events[0].start(2,clock);draw();assert.equal(jaw(),0)
})
