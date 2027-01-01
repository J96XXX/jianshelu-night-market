import assert from 'node:assert/strict'
import {Mesh,BufferAttribute,BufferGeometry,DoubleSide,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {castStats} from './anglingRules.js'
import {section,bridgeX,islandZ,data,island} from './island.js'
import {buildTile} from './islandTiles.js'

// Compare the float against the rendered sand skirt, not just the
// walkability ring. A "sea" cell can still be high and dry.
export async function checkWater({state,move,press,release,camera,fishing,hero,world},frame,tap){
 const {openWater}=await import('./portGround.js')
 const g=buildTile(data,{name:'ground'}).surface,geo=new BufferGeometry()
 geo.setAttribute('position',new BufferAttribute(g.position,3));geo.setIndex(new BufferAttribute(g.index,1))
 const ground=new Mesh(geo,new MeshBasicMaterial({side:DoubleSide})),ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
 const sites=[[-55.79,1090.09,-1.771],[291.37,813.26,.464],[96.27,1275.12,-2.809]]
 for(const {p:[x,z],dir:[u,v],length:l} of data.piers)sites.push([x+bridgeX+u*l,z+islandZ+v*l,Math.atan2(u,-v)])
 for(const z of [112,187,442,715,788])for(const s of [-1,1]){
   for(const gap of [.75,2.8])sites.push([bridgeX+s*(section(z).half-gap),z,s*Math.PI/2])
 }
 const {player}=state,{rig}=fishing
 const line=rig.root.children.find(o=>o.isLine).geometry.attributes.position
 const bad={},pt=new Vector3()
 let n=0
 for(const [x,z,a] of sites){
   move(x,z,a)
   assert.ok(!world.wall(x,z),[x,z])
   tap('KeyY');frame(30)
   press('Fire');release('Fire')
   const f=state.fishing
   assert.ok(f,[x,z])
   const bridge=z<803
   function blocked(q){
     const k=island.zone(q.x,q.z)
     if(k==='bridge')return q.y<section(q.z).y+(Math.abs(q.x-bridgeX)>section(q.z).half-.32?1.09:0)-.02
     if(k==='pier'||k==='land')return q.y<island.height(q.x,q.z)-.02
     return false
   }
   for(const portrait of [false,true]){
     innerWidth=portrait?390:1280;innerHeight=portrait?844:720;camera.aspect=innerWidth/innerHeight
     for(let j=0;j<12;j++){
       state.time+=.25;hero.skin.update(.07,0,0,0,0,state)
       Object.assign(f,{phase:j<3?'wait':j<6?'bite':'reel',elapsed:.4,tension:(j%3)/2,progress:j<6?0:j<9?.5:.987,barSize:.3,barY:.42,fishY:.5})
       castStats((j%3)/2,f.min,f)
       fishing.view(.02,.5)
       const b=rig.bobber.position
       const proj=b.clone().project(camera)
       function issue(kind){
         const key=(bridge?'bridge':'island')+kind
         bad[key]??={count:0,first:[x,z,j,portrait,proj.x.toFixed(2),proj.y.toFixed(2)]};bad[key].count++
       }
       n++
       ray.ray.origin.set(b.x-bridgeX,30,b.z-islandZ)
       if(!openWater(b.x,b.z)||!bridge&&ray.intersectObject(ground)[0]?.point.y>b.y-.09)issue('dry')
       if(Math.abs(proj.x)>.92||proj.y<-.60||proj.y>.92||proj.z>1)issue('frame')
       for(let k=1;k<96;k++)if(blocked(pt.lerpVectors(camera.position,b,k/96))){issue('camera');break}
       for(let k=0;k<line.count;k++)if(blocked(pt.fromBufferAttribute(line,k))){issue('line');break}
     }
   }
   tap('KeyQ')
   innerWidth=960;innerHeight=640;camera.aspect=1.5
 }
 console.log('island fishing',n,'poses',JSON.stringify(bad))
 assert.deepEqual(bad,{})
}
