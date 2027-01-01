import {readFileSync} from 'node:fs'
import {tag} from './fixture.mjs'
import {compact} from '../tools/archive.cjs'
import {makeActor} from '../../../actors.js'
import {loadHeroSkin} from '../../../heroSkin.js'
import {makeFleetCar} from '../../../fleet.js'
import {Box3,Vector3} from 'three'
import assert from 'node:assert/strict'
import {startBoarding,advanceBoarding} from '../../../boarding.js'
const hero=makeActor(),anim=tag(readFileSync('rocketbox-anims.json.gz').toString('base64'))
const spec=compact(readFileSync('assets/people/models/survival_character.low.glb.gz'))
const skin=hero.skin=await loadHeroSkin(hero,tag(spec),anim)
for(let i=0;i<40;i++)skin.update(1/40,0,0,0,0,{time:i/40})
for(const kind of ['city','taxi','sports','delivery','pickup','harborVan','police','ambulance','roadster','trail','tour']){
 const model=makeFleetCar(kind),p=model.profile
 const ride={car:true,model}
 for(let i=0;i<40;i++)skin.update(1/40,0,0,0,0,{time:i/40,ride})
 hero.root.updateMatrixWorld(true)
 const bounds=new Box3()
 for(const mesh of Object.values(skin.meshes)){
   if(!mesh.visible)continue
   mesh.computeBoundingBox()
   bounds.union(mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld))
 }
 assert.ok(p.open||bounds.max.y<p.H-.048,kind+' roof')
 assert.ok(bounds.min.y>.1,kind+' feet')
 const wheel=model.root.getObjectByName('方向盘')
 const measures=[]
 for(const side of ['L','R']){
   const hand=skin.model.getObjectByName('Bip01_'+side+'_Hand').getWorldPosition(new Vector3())
   wheel.worldToLocal(hand)
   assert.ok(Math.abs(hand.z)<.047&&Math.abs(Math.hypot(hand.x,hand.y)-.153)<.05,kind+' '+side+' grip')
   measures.push([hand.z,Math.hypot(hand.x,hand.y)-.153].map(x=>Math.round(1000*x)))
 }
 console.log(kind,p.H,p.lift,p.open,Math.round(1000*(p.H-bounds.max.y)),Math.round(1000*bounds.min.y),measures)
}
const head=skin.model.getObjectByName('Bip01_Head'),v=new Vector3(),pt=new Vector3()
const {m024_body:body,m024_head:face}=skin.meshes
function extreme(mesh,min,accept){
 const ids=[],attr=mesh.geometry.attributes.position
 for(let i=0;i<attr.count;i++)if(accept(attr.getY(i)))ids.push(i)
 return ()=>{
  let y=min?Infinity:-Infinity
  for(const i of ids){
   const h=mesh.getVertexPosition(i,pt).applyMatrix4(mesh.matrixWorld).y
   y=min?Math.min(y,h):Math.max(y,h)
  }
  return y
 }
}
const top=extreme(face,false,y=>y>1.73),bottom=extreme(body,true,y=>y<.16)
let t=0,frames=0
function tick(state){
 skin.update(1/60,0,0,0,0,{time:t,...state})
 hero.root.updateMatrixWorld(true)
 t+=1/60
}
for(const kind of ['sports','trail','tour','ambulance']){
 const car={car:true,x:0,z:0,a:0,model:makeFleetCar(kind)},p=car.model.profile
 for(const x of [-1.22,1.22]){
  let floor=10,roof=10
  for(let i=0;i<60;i++)tick({})
  for(const enter of [true,false]){
   const state={ride:enter?car:null}
   startBoarding(state,car,{x,z:0},enter)
   hero.root.position.x=enter?0:x
   for(let i=0;i<54&&state.boarding;i++){
    advanceBoarding(state,1/60)
    tick(state)
    frames++
    head.getWorldPosition(v)
    floor=Math.min(floor,bottom())
    if(Math.abs(v.x)<p.U+.13&&v.z>p.front&&v.z<p.back)roof=Math.min(roof,p.H-top())
   }
   assert.ok(!state.boarding)
  }
  hero.root.position.x=0
  assert.ok(floor>-.012&&roof>.048&&roof<1,kind+" "+x+" door clearance")
  console.log('doors',kind,x,{floor,roof})
 }
}
console.log('door frames',frames)
