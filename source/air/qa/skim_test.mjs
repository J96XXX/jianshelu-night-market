import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {createFlight,stepFlight,follow} from '../flight/index.js'

function course(surface){
 const f=createFlight({start:{x:0,y:0,z:0},goal:{x:0,y:0,z:800},floor:()=>58,
   probe:{surface,wooded:()=>false,trace:(_,d)=>d}})
 const step=(command={})=>stepFlight(f,{throttle:1,turn:0,lift:0,boost:true,...command},.01,true)
 for(let i=0;i<180;i++)step({throttle:0,boost:false})
 return {step,f}
}
test('local corridor ignores neighbouring towers and gives low boost feedback',()=>{
 const {step,f}=course(x=>({y:Math.abs(x)>3?53:0}))
 for(let i=0;i<400;i++)step()
 assert.ok(f.y<4&&f.speed>75&&f.rush>.65)
 const camera=new PerspectiveCamera()
 follow(camera,f,1.5)
 assert.ok(camera.fov>65)
 for(let i=0;i<320;i++)step({lift:1})
 assert.ok(f.y>70)
})
test('steep ridge and roof slow the hull before entry, then release it',()=>{
 const h=z=>z<55?0:z<70?(z-55)*1.8:z<110?27:z<135?58:0
 const {step,f}=course((x,z)=>({y:h(z)}))
 for(let i=0;i<1050;i++){
   const last=f.y
   step({lift:-1})
   assert.ok(f.y>=h(f.z)+2.8&&Math.abs(f.y-last)<.34)
 }
 assert.ok(f.z>220&&f.y<5)
 step({guide:true,throttle:0})
 assert.equal(f.phase,'lift')
})
