import {loadPerson} from './assets/people/archive.js'
import {guestCast,guestRig} from './assets/people/guest.js'
import {speechRig} from './speechMotion.js'
import {castFor} from './voiceCast.js'
import * as T from 'three'
import {bodyMotion} from './bodyMotion.js'
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js'

// The pool deliberately keeps the number of GLBs small.  Identity is supplied
// by the shared low meshes, while scale, material dye and role animation make
// repeated people read as different individuals.
const {damp,smoothstep}=T.MathUtils

function materialDye(model,index,role){
 const tones=[0xffffff,0xffe6dc,0xe4f0ff,0xfff1c9,0xdce8dc,0xffd9c8]
 const tint=new T.Color(tones[(index*7+(role==='cook'?2:0))%tones.length])
 const mats=[]
 model.traverse(o=>{
  if(!o.isSkinnedMesh)return
  const source=Array.isArray(o.material)?o.material:[o.material]
  // Materials are cloned once per actor, while their maps and shader programs
  // remain shared. This keeps role colour variants independent and safe.
  o.material=source.map(m=>{
   if(!m)return m
   const clone=m.clone()
   // Hair and eyelash cards are cutouts. Keep every surface in the depth pass.
   if(clone.transparent)clone.alphaTest=.39
   clone.transparent=false
   clone.depthWrite=true
   clone.opacity=1
   if(clone.color)clone.color.multiply(tint)
   if((role==='zhou'||role==='chen')&&m.name.includes('opacity')){
    // Only the hair cards get silver highlights. Skin and brows keep their maps.
    clone.emissive.setHex(role==='chen'?0x99958f:0x77746f)
   }
   if(role==='grill'&&m.name.endsWith('_body')){
    // Work apron in the shared male template's normalized bind coordinates.
    // It follows the same skin weights and does not add a transparent draw.
    clone.customProgramCacheKey=()=> 'grill-apron'
    clone.onBeforeCompile=shader=>{
     shader.vertexShader='varying vec3 apron;\n'+shader.vertexShader.replace('#include <begin_vertex>',
       '#include <begin_vertex>\n apron=position;')
     shader.fragmentShader='varying vec3 apron;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
       #include <map_fragment>
       float x=abs(apron.x),y=apron.y;
       float bib=1.-smoothstep(.15,.16,x);
       float waist=1.-smoothstep(.15,.18,y);
       float mask=max(bib,waist)*smoothstep(-.24,-.22,y)*(1.-smoothstep(.52,.54,y))*smoothstep(.01,.04,apron.z);
       vec3 cloth=vec3(.041,.023,.017)+.09*diffuseColor.rgb;
       float seam=1.-smoothstep(.002,.006,abs(y-.135));
       diffuseColor.rgb=mix(diffuseColor.rgb,cloth+seam*vec3(.24,.098,.025),mask);
     `)
    }
   }
   mats.push(clone)
   return clone
  })
  if(o.material.length===1)o.material=o.material[0]
 })
 return mats
}

// Three traverses hidden skeletons even when the crowd has already culled
// the whole actor. Leave explicit updateWorldMatrix calls (pose/IK) intact.
class CrowdRoot extends T.Group{
 updateMatrixWorld(force){
   if(this.visible)super.updateMatrixWorld(force)
 }
}
function makeActor(pool,index,role){
 const native=castFor(index,role),cast=guestCast(pool,native,index,role),id=cast.model
 const guest=cast!==native
 // Older seven-avatar preview archives predate the two specialist uniforms.
 const template=guest?pool.guest:pool.templates.get(id)||pool.templates.get(role==='dou'?'Female_Adult_02':'Male_Adult_07')
 // The female adult shoe meshes extend 24–29 mm below the common
 // adult animation origin. Keep the impact solver and seated poses intact.
 const sole=cast.gender==='female'&&cast.age!=='child'?(id==='Female_Adult_02'?.029:id==='Female_Adult_16'?.027:.024):0
 const model=cloneSkeleton(template.scene)
 const root=new CrowdRoot()
 root.name='rocketbox_pedestrian_'+index
 model.name='Rocketbox_'+id
 model.rotation.y=Math.PI
 model.position.y=.002
 root.add(model)
 const materials=materialDye(model,index,role)
 const grip=new T.Group(),carry=new T.Group()
 const motion=bodyMotion(model,grip,carry)
 const speech=speechRig(model,motion)
 const extra=guest?guestRig(root,model,index,motion,speech):null
 const rig=extra?.speechRig||speech
 const mixer=new T.AnimationMixer(model)
 const clips=cast.age==='child'&&pool.child?pool.child:pool
 const idle=mixer.clipAction(clips.idle),walk=mixer.clipAction(clips.walk)
 for(const action of [idle,walk])action.play().paused=true
 let moving=0,lastTime,near
 model.traverse(o=>{
  if(o.isSkinnedMesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false}
 })
 function pose(t,phase,speed,ride=false,gun=0,aim=false,kick=0,jump=0,turn=0,state={}){
  const dt=lastTime===undefined?1/60:Math.min(.13,Math.max(.001,t-lastTime))
  lastTime=t
  rig.clear()
  motion.restore()
  const planted=extra?.prepare(t,ride,jump,state)??true
  moving=state.islandActivity==='cycle'?0:damp(moving,planted?smoothstep(speed,.045,.55):0,17,dt)
  idle.time=(t+index*.37)%pool.idle.duration
  walk.time=((phase/(Math.PI*2)+8/36)%1)*pool.walk.duration
  idle.setEffectiveWeight(1-moving)
  walk.setEffectiveWeight(moving)
  mixer.update(0)
  extra?.step(dt,phase,speed,moving)
  motion.apply(dt,t,phase,speed,{...state,ride,kick,gun:role==='angler'?0:gun,
   fishing:state.reaction?null:state.islandActivity==='fish'?
    {phase:'reel',holding:(t+index)%9<2,tension:.28+.21*Math.cos(1.44*t+index)+.38*Math.max(0,Math.sin(1.4*t+index))**8}:
    role==='angler'?{}:null,aim},jump,state.vy)
  extra?.swing(phase,moving,state)
  if(extra)model.position.y+=extra.lift(moving,state,jump)
  else if(sole&&!ride&&!state.reaction?.impact&&!state.sit&&!state.islandActivity)model.position.y+=sole
  if(!state.reaction){
   motion.head.rotateX(Math.sin(t*1.8+index)*.07*(1-moving))
   if(cast.age==='elder')motion.chest.rotateZ(.085)
   if((role==='cook'||role==='grill')&&!ride){
    const reach=.5+.5*Math.sin(t*1.83+index)
    motion.arm(true,.28+.36*reach,.65-.26*reach,.12,.36)
    motion.arm(false,.34,.55,.12,.42)
   }
  }
 }
 function perform(t,phase,speed,state={}){
  if(state.talk)motion.head.rotateZ(Math.sin(t*4.2+index)*.058)
  if(state.alert)motion.chest.rotateZ(.12)
  if(state.serve>=0&&state.serve<1)motion.arm(true,.56*Math.sin(state.serve*Math.PI),0)
 }
 function posture(fall,flinch,windup,speaking,alert=0){
  if(windup)motion.arm(true,-.42*windup,.62*windup)
  if(alert)motion.arm(false,.56*alert,.98*alert)
 }
 function setHeadLod(value){
  if(near===!!value)return
  near=!!value
  // Only the animation budget changes at distance. No surface is hidden.
  model.traverse(o=>{if(o.morphTargetInfluences)o.morphTargetInfluences.fill(0)})
 }
 const actor={cast,setBeach:extra?.setBeach,speechRig:rig,root,model,head:motion.head,grip,carry,pose,perform,posture,carryPose:motion.carryPose,setHeadLod,
  dye(hex){for(const m of materials)if(m.color)m.color.setHex(hex||0xffffff)},
  get strideScale(){return guest?root.scale.z:root.scale.x},
  get activeRoot(){return model}}
 // Apply a full-weight clip before the very first render, including culled spawns.
 pose(0,0,0,role==='rider')
 root.updateMatrixWorld(true)
 root.userData.rocketbox=true
 return actor
}

export async function loadCrowdSkinPool(tag,clips={}){
 if(!tag)return null
 const raw=tag.textContent?.trim()
 if(!raw||raw==='[]'||raw==='CROWD_MODELS'){tag.remove();return null}
 let specs
 try{specs=JSON.parse(raw)}catch(err){console.warn('Rocketbox 人群模型池元数据无效',err);tag.remove();return null}
 const parsed=await Promise.all(specs.map(async spec=>[spec.id,await loadPerson(spec.data)]))
 tag.remove()
 const templates=new Map(parsed)
 // Never silently substitute a differently aged avatar in a cast archive.
 if(templates.has('Female_Child_02')!==templates.has('Police_Male_05'))throw Error('声形模型池缺少儿童或巡逻员')
 if(templates.size!==specs.length)throw Error('重复的人物模型')
 const idle=clips.idle_breathe||clips.idle,walk=clips.walk
 if(!idle||!walk)throw Error('人群缺少待机或步行动画')
 for(const {scene} of templates.values())for(const clip of [idle,walk]){
  for(const track of clip.tracks)if(!scene.getObjectByName(track.name.split('.')[0]))throw Error('人群骨骼不匹配 '+track.name)
 }
 const pool={templates,idle,walk,create(index,role){return makeActor(pool,index,role)}}
 if(specs[0]?.guest){
  try{
   const guest=await loadPerson(specs[0].guest)
   const mesh=guest.scene.getObjectByName('ArmyGuest')
   if(!mesh?.isSkinnedMesh||!mesh.geometry.attributes.weights_1||!mesh.geometry.attributes._cut||
      !guest.scene.getObjectByName('jaw')||[idle,walk].some(c=>c.tracks.some(t=>
       !guest.scene.getObjectByName(t.name.split('.')[0]))))throw Error('骨骼或蒙皮缺失')
   pool.guest=guest
  }catch(err){console.warn('海岸游客载入失败，保留原人群',err)}
 }
 const child=templates.get('Female_Child_02')
 if(child){
  // Only the pelvis is translated by these clips. Retarget its rest height
  // once so the smaller rig's boots stay on the pavement.
  const ratio=child.scene.getObjectByName('Bip01_Pelvis').position.y/.89502
  pool.child={idle:idle.clone(),walk:walk.clone()}
  for(const clip of Object.values(pool.child)){
   const track=clip.tracks.find(t=>t.name==='Bip01_Pelvis.position')
   if(track)for(let i=0;i<track.values.length;i++)track.values[i]*=ratio
  }
 }
 return pool
}
