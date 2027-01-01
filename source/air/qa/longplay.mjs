import assert from 'node:assert/strict'
import {point,walkGuide} from '../../guidance.js'
import {crossingTurn} from '../../islandRadar.js'
import {portalAt,bridgeX,bridgeEnd} from '../../island.js'
import {nightTrip} from '../../nightTrip.js'
import {writeFileSync} from 'node:fs'
// Actual keyboard locomotion with a steering bot. The guide reads the
// running world's walls. No debug relocation, invulnerability, NPC changes,
// currency grants or player velocity edits.
export async function check({sim,frame,get,tap}){
 const {state:s,world,press,release}=sim,p=s.player
 const {readFileSync}=await import('node:fs')
 // Load the same independent route calculator and port terrain that
 // the continuous walk test uses. Restore the harness before any inputs.
 const saved=globalThis.document,oldSelf=globalThis.self
 const {terrain,boxes,cylinders}=JSON.parse(readFileSync('../resources/port/collision.json'))
 const samples=Array(57*57)
 for(let i=0;i<terrain.length;i+=3)samples[Math.round((terrain[i]+70)/2.5)+57*Math.round((terrain[i+2]+70)/2.5)]=Math.round(terrain[i+1]*1000)
 globalThis.self=globalThis
 globalThis.document={getElementById:()=>({textContent:JSON.stringify({boxes,cylinders,samples}),remove(){}}),createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})}
 const {homeGuide}=await import('../residence.js')
 const backHome=homeGuide(world)
 globalThis.document=saved
 globalThis.self=oldSelf
 const start=[p.x,p.z],xHome=start[0]+1.69,zHome=start[1]-1.45
 const trip=nightTrip(['回家',73,xHome,true])
 const rows=[],text=k=>get(k).textContent
 const goGate=process.env.SLOW_BRIDGE!=='1'
 const hold=new Set()
 function holdKey(code,on){
   if(on&&!hold.has(code)){press(code);hold.add(code)}
   if(!on&&hold.delete(code))release(code)
 }
 const gap=(q)=>Math.hypot(p.x-q.x,p.z-q.z)
 const map=(x,z)=>({x,z})
 const pos=()=>[p.x.toFixed(2),p.z.toFixed(2)]
 const print=(...args)=>console.log(...args,...pos(),text('waypoint'),get('prompt').hidden?'':get('prompt').innerHTML)
 let stalled=0,walked=0,calls=0,steps=0,leg=0,guide,d
 let idle=0,moveStart=0,trial=0,checkpoint=map(p.x,p.z),last=null,waits=0
 const steer=(q)=>{
   const r=gap(q)
   if(r<.001)return
   s.yaw=Math.atan2(q.x-p.x,p.z-q.z)
   holdKey('ShiftLeft',r>5&&p.x<210&&p.z<87)
   holdKey('KeyW',true)
 }
 const pause=()=>{holdKey('ShiftLeft',false);holdKey('KeyW',false)}
 const advance=(ms=55)=>{
   const old=map(p.x,p.z)
   frame(ms);calls++
   assert.ok(!s.down&&!s.modal&&!s.ride)
   assert.ok(Number.isFinite(p.x+p.z+p.y+s.yaw))
   const delta=gap(old)
   if(delta<2)walked+=delta
   else assert.ok(delta>689&&delta<780)
 }
 advance();tap('KeyM');get('tourRoute').click();advance()
 for(let j=0;j<20000;j++){
   const stage=Number(text('objective').match(/夜游 (\d)\//)?.[1])
   if(!stage&&leg===5&&Math.hypot(p.x-xHome,p.z-zHome)<9)break
   if(stage!==leg){
     print('leg',stage,'frame',calls,'metres',walked.toFixed(1))
     assert.equal(stage,leg+1)
     rows.push({stage,x:p.x,z:p.z,metres:walked,time:s.time})
     if(leg)assert.ok(trip.step(d,p,null,'',false))
     leg=stage
     d={...point(trip.next),tour:stage}
     guide=walkGuide(world,d)
     last=null;waits=0
   }
   const gate=portalAt(p)
   if(goGate&&gate&&(leg===4&&gate.id==='island'||leg===5&&gate.id==='port')){
     print('gate',gate.id)
     pause();tap('KeyE')
     for(let k=0;k<230&&portalAt(p);k++)advance(17)
     assert.ok(!portalAt(p))
     steps++
     continue
   }
   let turn=crossingTurn(p,d,null)
   if(turn===undefined){
     turn=leg===5?backHome(p,null,s.time):guide(p,s.time)
   }
   if(!turn){pause();advance(20);if(++waits>90){print('wait');throw Error('route wait')}continue}
   waits=0
   if(last&&gap(last)<.16)idle++
   else {last=map(p.x,p.z);idle=0}
   if(idle>120){print('stuck',turn);throw Error('no progress')}
   if(idle>10){
     if(idle===11){stalled++;print('yield',turn.x,turn.z);assert.ok(stalled<7)}
     if(idle<21)pause()
     else {steer(turn);s.yaw+=(idle<52?1:-1)*1.1}
   }else steer(turn)
   advance(gap(turn)<1?28:62)
   if(j%1600===0)print('walk',j)
 }
 pause()
 print('finished',calls,walked.toFixed(1),steps,stalled)
 assert.equal(leg,5);assert.ok(Math.hypot(p.x-xHome,p.z-zHome)<9)
 assert.equal(steps,goGate?2:0)
 tap('KeyM')
 assert.match(text('tourTicket'),/票根/)
 console.log(text('tourTicket'))
 writeFileSync('.mecha/'+(goGate?'live':'slow')+'.json',JSON.stringify({walked,calls,steps,stalled,rows,ticket:text('tourTicket')}))
}
