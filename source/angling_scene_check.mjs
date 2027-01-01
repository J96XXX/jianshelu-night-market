import assert from 'node:assert/strict'
import {castStats} from './anglingRules.js'

// Run after the built game has populated the collision data and animated rig.
// Sample the actual rod line, both camera layouts and water/land transitions.
export async function checkCastGeometry(sim,frame,tap){
 const {state,world,move,press,release}=sim
 const player=state.player
 const {camera,fishing,hero}=sim
 const {openWater,portHeight,castSite,coastHeight}=await import('./portGround.js')
 const {rig}=fishing
 const line=rig.root.children.find(o=>o.isLine).geometry.attributes.position
 const terrain=(x,z)=>x<96?coastHeight(x,z):portHeight(x,z)
 const deck=v=>!openWater(v.x,v.z)&&v.y<terrain(v.x,v.z)-.008
 const beam=(c,b)=>{
   const at=c.clone()
   for(let i=1;i<60;i++)if(deck(at.lerpVectors(c,b,i/60)))return true
   return false
 }
 const sites=[
   [24,95],[96,95],[132,81],[164,88],[143,108],[191,82],[229,122],[226.2,133],[230.5,132],[232,131],
   [166,80.1],[40,95],[86,94],[110,95],[133,82.3],[175,82.5],[157,80],[144,96],[145.2,98],
   [168,95],[194,106],[228,110],[228,120],[228,134],[225,131],[231,131],[204,81]]
 const cnt={},bad={}
 function log(k,hit,x,z,d){
   cnt[k]??=0
   if(hit){ cnt[k]++;bad[k]??=[x,z,d,state.fishing.phase,state.fishing.min,state.fishing.distance,state.fishing.progress] }
 }
 for(const [x,z] of sites){
   for(let k=0;k<8;k++){
     const a=k*Math.PI/4
     move(x,z,a)
     if(world.wall(x,z))continue
     const aim=castSite(player,a)
     if(!aim)continue
     tap('KeyY');frame(90)
     assert.equal(state.gun,9);assert.ok(!state.fishing)
     press('Fire');release('Fire')
     const f=state.fishing
     assert.ok(f.min>=3.5&&f.min<6.5&&f.distance===f.min)
     // The chase camera is still free on equip. Its first fishing view now
     // runs on use. Warm it once, then require zero probes on repeated views.
     fishing.view(.03,0)
     const originalWall=world.wall
     let wallCalls=0
     world.wall=(...args)=>{wallCalls++;return originalWall(...args)}
     for(let i=0;i<48;i++){
       const power=[0,.5,1][i%3]
       const portrait=i%24>=12
       innerWidth=portrait?375:960
       innerHeight=portrait?812:640
       camera.aspect=innerWidth/innerHeight
       f.phase=i%12<3?'wait':i%12<6?'bite':'reel'
       Object.assign(f,{barSize:.3,barY:.42,fishY:.5,elapsed:.4,tension:(i%3)/2,progress:i%12<6?0:i%12<9?.5:.987})
       state.time+=.495
       hero.skin.update(.075,0,0,0,0,state)
       castStats(power,f.min,f)
       fishing.view(.03,i>=24?1:0)
       if(i===0)assert.equal(wallCalls,0,'fixed camera should reuse previous obstruction checks')
       const b=rig.bobber.position
       const mid=b.clone(),pt=b.clone(),end=b.clone()
       let clip=false
       for(let i=1;i<line.count;i++){
         pt.fromBufferAttribute(line,i-1)
         end.fromBufferAttribute(line,i)
         if(deck(end)||deck(mid.lerpVectors(pt,end,.5)))clip=true
       }
       log('total',true,x,z,k)
       log('dry',!openWater(b.x,b.z),x,z,k)
       log('line',clip,x,z,k)
       log('camera',beam(camera.position,b),x,z,k)
       log('noHero',!hero.root.visible,x,z,k)
       log('cameraInHead',camera.position.distanceTo(player.clone().setY(player.y+1.55))<.4&&hero.root.visible,x,z,k)
       const proj=b.clone().project(camera)
       log('offFrame',Math.abs(proj.x)>.92||Math.abs(proj.y)>.92,x,z,k)
       log('belowPanel',Math.abs(proj.x)<.46&&proj.y<-.6,x,z,k)
     }
     world.wall=originalWall
     if(x===40&&k===0){
       const fish=hero.root.parent.children.find(c=>c.visible&&c.morphTargetInfluences?.length===9)
       assert.ok(fish,'animated fish mesh missing')
       const version=fish.geometry.attributes.color.version
       for(const progress of [.44,.46,.42,.47]){
         f.progress=progress
         fishing.view(.02,0)
         assert.equal(fish.visible,progress>.45)
         assert.equal(fish.geometry.attributes.color.version,version,'repeated fish palette upload')
       }
     }
     tap('KeyQ');innerWidth=960;innerHeight=640;camera.aspect=1.5
   }
 }
 assert.ok(cnt.total>=9216,'lost shoreline samples')
 for(const [key,n] of Object.entries(cnt)){
   if(key!=='total')assert.equal(n,0,key+' first failure '+JSON.stringify(bad[key]))
 }
 console.log(cnt.total+' rig samples, clear float, deck, sightline and framing, camera and palette reuse OK')
}
