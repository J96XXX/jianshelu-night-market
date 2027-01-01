import {lifeProps} from './islandLife.js'
import {speaker} from './dailyLife.js'
import {bindCast} from './voiceCast.js'
import {vehicleGap,contactRadius} from './contacts.js'
import {advanceReaction,checkVehicle} from './reactions.js'
import {phaseDelta} from './gait.js'
import * as T from 'three'
import { makeActor } from './actors.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { apparel, S, panel, makeCap } from './apparel.js'

const { sin, cos, PI } = Math
const TWO_PI = PI * 2
const FAR_CULL_D2 = 58 * 58
const HEAD_LOD_D2 = 22 * 22
const ROD_LEN = 1.72
const LINE_SEGS = 4

const ANGLER_SPECS = [
  { pierX: -22, side: 1, z: 7, index: 2, cap: 0x263240, bucket: 0x3b5868, seed: 0.4 },
  { pierX: 2, side: -1, z: 13, index: 5, cap: 0x4a4538, bucket: 0x6b4b32, seed: 2.1 },
  { pierX: 28, side: -1, z: 10, index: 12, cap: 0x2c3b36, bucket: 0x45505a, seed: 4.3 }
]

const STROLLER_SPECS = [
  { xMin: -135, xMax: -78, z: -2.92, y: 1.748, speed: 1.05, pause: 2.4, offset: 13, index: 8 },
  { xMin: -133, xMax: -80, z: -2.34, y: 1.748, speed: .92, pause: 3, offset: 46, index: 9 },
  { xMin: -14, xMax: -5, z: -2.45, y: 1.81, speed: 0.92, pause: 3.2, offset: 1.5, index: 6 },
  { xMin: 20, xMax: 26, z: -2.45, y: 1.81, speed: 0.84, pause: 2.8, offset: 9.4, index: 4 }
]

let shared = null
function getShared() {
  if (shared) return shared

  let shadowMat
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 32
    const ctx = cv.getContext('2d')
    const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15)
    g.addColorStop(0, 'rgba(5,8,14,0.44)')
    g.addColorStop(0.65, 'rgba(5,8,14,0.2)')
    g.addColorStop(1, 'rgba(5,8,14,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 32, 32)
    const tex = new T.CanvasTexture(cv)
    shadowMat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  } else {
    shadowMat = new T.MeshBasicMaterial({ color: 0x05080e, transparent: true, opacity: 0.34, depthWrite: false })
  }

  const shadowGeo = new T.CircleGeometry(0.36, 14)
  shadowGeo.rotateX(-PI / 2)

  const grip = new T.CylinderGeometry(.013,.015,.28,12).rotateX(PI/2).translate(0,0,-.06)
  const gripPieces = [panel(grip,0x805637,S.grip)]
  for(const z of [-.19,-.16,.046,.074]){
    const ferrule = new T.CylinderGeometry(.0156,.0156,.007,12).rotateX(PI/2).translate(0,0,z)
    gripPieces.push(panel(ferrule,0x46464a,S.metal))
  }
  const handleGeo = mergeGeometries(gripPieces)
  const shaftGeo = new T.CylinderGeometry(0.0035, 0.0105, ROD_LEN - 0.16, 6)
  shaftGeo.rotateX(PI / 2)
  shaftGeo.translate(0, 0, -(0.16 + (ROD_LEN - 0.16) * 0.5))

  const reelGeo = new T.CylinderGeometry(0.022, 0.022, 0.026, 8)
  reelGeo.rotateZ(PI / 2)
  reelGeo.translate(0, -0.028, -0.14)

  const bobberGeo = new T.SphereGeometry(0.022, 8, 6)
  bobberGeo.scale(0.85, 1.35, 0.85)

  const bucketGeos = new Map()
  const bucketWaterGeo = new T.CircleGeometry(0.129, 20)
  bucketWaterGeo.rotateX(-PI / 2)
  bucketWaterGeo.translate(0, 0.19, 0)

  shared = {
    shadowGeo,
    shadowMat,
    handleGeo,
    shaftGeo,
    reelGeo,
    bobberGeo,
    bucketGeos,
    bucketWaterGeo,
    shaftMat: new T.MeshStandardMaterial({ color: 0x262930, roughness: 0.45, metalness: 0.35 }),
    reelMat: new T.MeshStandardMaterial({ color: 0x6b7480, roughness: 0.35, metalness: 0.65 }),
    lineMat: new T.LineBasicMaterial({ color: 0xcfdce8, transparent: true, depthWrite: false, opacity: 0.42 }),
    bobberMat: new T.MeshStandardMaterial({ color: 0xd94b34, roughness: 0.5 }),
    waterMat: new T.MeshStandardMaterial({ color: 0x182a36, roughness: 0.25, metalness: 0.2 })
  }
  return shared
}

function addShadow(parent, res) {
  const m = new T.Mesh(res.shadowGeo, res.shadowMat)
  m.position.y = 0.012
  parent.add(m)
  return m
}

function addBucket(parent, x, y, z, hex, res) {
  const g = new T.Group()
  g.name = 'pier_bucket'
  g.position.set(x, y, z)
  if (!res.bucketGeos.has(hex)) {
    // Turn the wall, moulded strengthening rings and rolled lip together.
    const profile = [[0,0],[.105,0],[.11,.009],[.11,.022],[.108,.024],
      [.133,.201],[.141,.206],[.141,.212],[.135,.214],[.138,.237],
      [.147,.239],[.147,.25],[.135,.25],[.129,.205],[.105,.016],[0,.016]]
    const parts = [panel(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),20),hex,S.plastic)]
    const arc = []
    for(let k=0;k<=14;k++){
      const a=k*PI/14
      arc.push(new T.Vector3(.144*cos(a),.222-.061*sin(a),.144*sin(a)))
    }
    parts.push(panel(new T.TubeGeometry(new T.CatmullRomCurve3(arc),18,.003,5),0xaaa8a1,S.metal))
    parts.push(panel(new T.CylinderGeometry(.009,.009,.086,8).rotateZ(PI/2).translate(0,.161,.143),0x272a2b,S.sole))
    for(const side of [-1,1]){
      parts.push(panel(new T.CylinderGeometry(.013,.013,.012,8).rotateZ(PI/2).translate(side*.14,.222,0),hex,S.plastic))
    }
    res.bucketGeos.set(hex,mergeGeometries(parts))
  }
  const body = new T.Mesh(res.bucketGeos.get(hex),apparel)
  const water = new T.Mesh(res.bucketWaterGeo, res.waterMat)
  g.add(body, water)
  parent.add(g)
  return g
}

function addRod(grip, res) {
  const rod = new T.Group()
  rod.position.set(0, -0.02, -0.01)
  rod.rotation.set(0.96, 0.16, 0)
  rod.add(
    new T.Mesh(res.handleGeo, apparel),
    new T.Mesh(res.shaftGeo, res.shaftMat),
    new T.Mesh(res.reelGeo, res.reelMat)
  )
  grip.add(rod)
  return rod
}

function wrapAngle(a) {
  return ((((a + PI) % TWO_PI) + TWO_PI) % TWO_PI) - PI
}

function evalStroll(spec, t) {
  const dist = spec.xMax - spec.xMin
  const walkT = dist / spec.speed
  const half = walkT + spec.pause
  const cycle = half * 2
  const u = (((t + spec.offset) % cycle) + cycle) % cycle

  const smoothMove = (localT, dir) => {
    const f = localT / walkT
    const s = f * f * (3 - 2 * f)
    const x = dir > 0 ? spec.xMin + dist * s : spec.xMax - dist * s
    // Differentiate the smoothstep above so strides track actual travel.
    return { x, speed: spec.speed * 6 * f * (1 - f), angle: dir > 0 ? PI * 0.5 : -PI * 0.5 }
  }

  if (u < walkT) return smoothMove(u, 1)
  if (u < half) {
    const p = (u - walkT) / spec.pause
    const angle = p < 0.72 ? PI : -PI * 0.5
    return { x: spec.xMax, speed: 0, angle, pause:p }
  }
  if (u < half + walkT) return smoothMove(u - half, -1)
  const p = (u - half - walkT) / spec.pause
  const angle = p < 0.72 ? PI : PI * 0.5
  return { x: spec.xMin, speed: 0, angle, pause:p }
}

// Recover the phase from the actual horizontal position after a shove
// or a retreat. Inverting smoothstep keeps both directions on the same
// rail. Never move the actor to match a later point on the clock.
function joinLane(s,x,direction){
  const q=s.spec,span=q.xMax-q.xMin,duration=span/q.speed
  const f=T.MathUtils.clamp((x-q.xMin)/span,0,1)
  const u=.5-sin(Math.asin(1-2*f)/3)
  s.clock=(direction>0?u*duration:duration+q.pause+(1-u)*duration)-q.offset
  s.x=x;s.dir=1;s.wait=0
}

export function addPierFolk(group, lighting, world, offsetZ=0, offsetX=0, floor, approach) {
  const res = getShared()
  const folk = new T.Group()
  folk.name = 'pierFolk'
  group.add(folk)

  const tipPos = new T.Vector3()
  const anglers = ANGLER_SPECS.map(spec => {
    const actor = makeActor(spec.index, 'angler')
    const x = spec.pierX + spec.side * 1.18
    const y = 1.66
    const z = spec.z
    const facing = spec.side > 0 ? PI * 0.5 : -PI * 0.5

    actor.root.position.set(x, y, z)
    actor.root.rotation.y = -facing
    const shadow=addShadow(actor.root, res)
    // One representative of the shared contact disc, never a whole rig.
    if(spec===ANGLER_SPECS[0])approach?.push(shadow)
    actor.head.add(makeCap(spec.cap))
    const rod = addRod(actor.grip, res)
    folk.add(actor.root)

    const bucket = addBucket(folk, x - spec.side * 0.36, y, z + 0.38, spec.bucket, res)

    const lineArr = new Float32Array((LINE_SEGS + 1) * 3)
    const lineAttr = new T.BufferAttribute(lineArr, 3)
    lineAttr.setUsage(T.DynamicDrawUsage)
    const lineGeo = new T.BufferGeometry()
    lineGeo.setAttribute('position', lineAttr)
    const line = new T.Line(lineGeo, res.lineMat)
    line.frustumCulled = false
    folk.add(line)

    const bobber = new T.Mesh(res.bobberGeo, res.bobberMat)
    folk.add(bobber)

    return { actor, rod, line, lineArr, lineAttr, bobber, bucket, x, y, z, side: spec.side, index: spec.index, seed: spec.seed }
  })

  // Keep the promenade side of the quay posts. The surface slopes slightly
  // along each walk, so the render root and the speaker use the same height.
  const groundAt=(spec,x)=>floor?.(x+offsetX,spec.z+offsetZ)??spec.y
  const strollers = STROLLER_SPECS.map(spec => {
    const actor = makeActor(spec.index,'visitor')
    const init = evalStroll(spec, 0)
    actor.root.position.set(init.x, groundAt(spec,init.x), spec.z)
    actor.root.rotation.y = -init.angle
    addShadow(actor.root, res)
    folk.add(actor.root)
    return { actor, spec, clock:0,dir:1,wait:0,x: init.x, angle: init.angle, phase: spec.offset * 1.7 }
  })

  const residents=[...anglers,...strollers]
  lighting.trackPier(residents.map(p => p.actor.root))
  // Keep interaction coordinates in world space and the harbor props local.
  if(world)for(const a of residents){
    const {position,rotation}=a.actor.root
    a.person={actor:a.actor,post:true,job:'pier',name:a.rod?'钓友':'游客',
      i:a.index??a.spec.index,angle:rotation.y,x:position.x+offsetX,z:position.z+offsetZ,groundY:position.y}
    bindCast(a.person,a.person.i,a.rod?'angler':'visitor')
    world.extras.push(a.person)
  }
  const pinned=()=>true
  function react(a,game,dt,time,visible=true){
    const p=a.person
    if(!p||!game)return false
    if(p.bump?.end<=time)p.bump=null
    if(visible){
      if(!p.reaction)p.angle=a.actor.root.rotation.y
      checkVehicle(p,game)
    }
    const impact=p.reaction?.impact?.vehicle
    const was=p.reaction?.kind
    const reaction=advanceReaction(p,game,dt,impact?world.blocked:pinned)
    if(reaction)p.evacuation=0
    if(visible&&a.spec&&was==='duck'&&!reaction&&!p.returning){
      const away=p.x>=game.player.x?1:-1
      const room=away>0?a.spec.xMax-a.x:a.x-a.spec.xMin
      joinLane(a,a.x,room>1.2?away:-away)
      p.evacuation=time+1.95
    }
    // Physics is in world space. Don't overwrite the sidestep or recoil
    // with the promenade spline on the next rendered frame.
    if(impact||p.nudge||p.returning){
      p.nudge=0
      const dx=a.x+offsetX-p.x,dz=(a.z??a.spec.z)+offsetZ-p.z
      const d=Math.hypot(dx,dz)
      a.recoverySpeed=0
      if(d&&!reaction&&time-(p.lastBumper??-1)>.24){
        const k=Math.min(1,dt*1.4/d)
        if(!world.blocked(p.x+dx*k,p.z+dz*k,.18)){
          p.x+=dx*k;p.z+=dz*k
          a.recoverySpeed=d*k/dt
          a.recoveryYaw=Math.atan2(-dx,-dz)
        }else if(a.spec&&p.x-offsetX>=a.spec.xMin&&p.x-offsetX<=a.spec.xMax){
          // A car may now occupy the old mark. Rejoin at the closest
          // free point on the same promenade, not through the bumper.
          if(!world.blocked(p.x,a.spec.z+offsetZ,.21))joinLane(a,p.x-offsetX,dx>0?-1:1)
        }
      }
      p.returning=Math.hypot(a.x+offsetX-p.x,(a.z??a.spec.z)+offsetZ-p.z)>.0001
      p.groundY=floor?.(p.x,p.z)??p.groundY
      a.actor.root.position.set(p.x-offsetX,p.groundY,p.z-offsetZ)
    }
    if(a.rod)a.rod.visible=!reaction&&!p.returning
    if(reaction||p.returning){
      lifeProps(a.actor,null)
      p.activity=null
      a.nextPose=0
    }
    if(!reaction||!visible)return false
    if(!reaction.impact){
      p.angle+=wrapAngle(reaction.heading-p.angle)*(1-Math.exp(-dt*8))
    }
    a.actor.root.rotation.y=p.angle
    if(a.spec)a.angle=-p.angle
    a.actor.pose(time,0,0,false,0,false,0,0,0,{reaction})
    return true
  }
  let lastTime = -1

  function updateAngler(a, time, sky, speaking) {
    // The float dips first. The rod follows with a delayed hookset and
    // settles more slowly. All vertices follow the transformed rod tip.
    const hour=sky?.hour??12
    const tide=hour>=5&&hour<9||hour>=17&&hour<20
    const phase=(time+a.seed*3.9)%(tide?9.3:14.7)
    const dip=phase<.65?sin(PI*phase/.65):0
    const lift=phase>.37&&phase<2.27?sin(PI*(phase-.37)/1.9)**2:0
    if(a.person)a.person.activity='fish'
    a.actor.pose(time, 0, 0, false, 1, false, 0, 0, 0, {bump:a.person?.bump})
    a.actor.perform(time, 0, 0, { i: a.index, gun: 1, talk:speaking })
    a.actor.head.rotateY(0.08 * sin(time * 0.55 + a.seed))
    a.actor.head.rotateX(-0.1 + 0.03 * sin(time * 0.9 + a.seed))
    a.rod.rotation.x = 0.96 + .23*lift + 0.028 * sin(time * 1.15 + a.seed)
    a.rod.rotation.z = 0.016 * sin(time * 0.72 + a.seed * 1.3)

    // Compute rod tip in harbor-local coordinates without depending on parent world matrices.
    tipPos.set(0, 0, -ROD_LEN)
    let o = a.rod
    while (o && o !== folk) {
      o.updateMatrix()
      tipPos.applyMatrix4(o.matrix)
      o = o.parent
    }

    const driftX = a.side * 0.24 + 0.05 * sin(time * 0.85 + a.seed)
    const driftZ = 0.06 * cos(time * 0.68 + a.seed)
    const wx = tipPos.x + driftX
    const wz = Math.min(15.6, tipPos.z + driftZ)
    const bobY = (.012+.009*(sky?.rain||0))*sin(time*2.3+a.seed)-.047*dip+.068*lift

    a.bobber.position.set(wx, 0.014 + bobY, wz)

    for (let k = 0; k <= LINE_SEGS; k++) {
      const f = k / LINE_SEGS
      const sag = sin(f * PI) * 0.06
      const i3 = k * 3
      a.lineArr[i3] = tipPos.x + (wx - tipPos.x) * f
      a.lineArr[i3 + 1] = tipPos.y * (1 - f) + a.bobber.position.y*f - sag*(1-.88*lift)
      a.lineArr[i3 + 2] = tipPos.z + (wz - tipPos.z) * f
    }
    a.lineAttr.needsUpdate = true
  }

  function update(time = 0, px = 0, pz = 0, game) {
    const rawDt = lastTime < 0 ? 0.016 : time - lastTime
    const dt = rawDt > 0 && rawDt < 0.5 ? Math.min(0.09, rawDt) : 0.016
    const snap = rawDt < 0 || rawDt >= 0.5
    lastTime = time

    // Culling saves skeleton updates, never pauses a witness call or recovery.
    for(const a of residents){
      const p=a.person
      if(!p||!(p.reaction||p.returning||p.nudge))continue
      if(!group.visible||(px-a.x)**2+(pz-(a.z??a.spec.z))**2>FAR_CULL_D2)react(a,game,dt,time,false)
    }
    if(!group.visible)return
    const sky=game?.climate?.sky,hour=sky?.hour??12
    const wet=game?.raining||(sky?.rain??0)>.22
    const day=hour>=6&&hour<20
    const voice=game&&speaker(game)
    const hasPlayer = Number.isFinite(px) && Number.isFinite(pz)

    for (let i = 0; i < anglers.length; i++) {
      const a = anglers[i]
      const d2 = hasPlayer ? (px - a.x) * (px - a.x) + (pz - a.z) * (pz - a.z) : 100
      const far = d2 > FAR_CULL_D2
      const show = !far
      const fresh=!a.actor.root.visible||snap
      a.actor.root.visible = show
      a.line.visible = show
      a.bobber.visible = show
      a.bucket.visible = !far
      if (!show) continue
      if (a.actor.setHeadLod) a.actor.setHeadLod(d2 < HEAD_LOD_D2, false)
      if(react(a,game,dt,time)||a.person?.returning){
        a.line.visible=a.bobber.visible=false
        if(!a.person.reaction)a.actor.pose(time,time*5,1.4)
        continue
      }
      if(!fresh&&time<a.nextPose&&a.person!==voice&&!a.person?.bump)continue
      a.nextPose=time+(d2<144?0:d2<576?1/30:1/15)
      const rest=-a.side*PI*.5
      a.actor.root.rotation.y+=wrapAngle(rest-a.actor.root.rotation.y)*(1-Math.exp(-dt*9))
      if(a.person)a.person.angle=a.actor.root.rotation.y
      if(Math.abs(wrapAngle(rest-a.actor.root.rotation.y))>.025){
        a.line.visible=a.bobber.visible=a.rod.visible=false
        a.nextPose=0
        a.actor.pose(time,0,0)
        continue
      }
      updateAngler(a,time,sky,!!voice&&a.person===voice)
    }

    for (let i = 0; i < strollers.length; i++) {
      const s = strollers[i]
      // Freeze the local walk clock during encounters. Turning back on
      // a blocked promenade reuses the same arc, without a catch-up step.
      const p=s.person,v=game?.ride
      const near=(px-s.x)**2+(pz-s.spec.z)**2
      const speaking=!!voice&&voice===p
      const disturbed=p&&(p.reaction||p.focus||p.nudge||p.returning||p.bump?.end>time)
      const escaping=p?.evacuation>time
      const attentive=!disturbed&&!escaping&&!speaking&&!wet&&!v&&!game?.aim&&!game?.heat&&!game?.dispute
      const interested=attentive&&near>2&&near<32&&(game?.dancing||game?.fishing?.phase==='caught')
      if(!interested||time>=s.watchUntil)s.watchUntil=0
      if(interested&&time>=(s.checkAt??0)){
        s.checkAt=time+.24
        if(world?.clear?.(game.player,p)===false)s.watchUntil=0
        else if(!s.watchUntil&&time>=(s.resumeAt??0)){
          s.watchUntil=time+4.5+s.spec.index%3
          s.resumeAt=s.watchUntil+6
        }
      }
      const watch=!!s.watchUntil
      const step=dt*s.dir*(escaping?2.25:wet?1.26:day?1:.82)
      let pose=evalStroll(s.spec,s.clock)
      const before=s.x
      if(!disturbed&&!speaking&&!watch){
        const q=evalStroll(s.spec,s.clock+step)
        const x=q.x+offsetX,z=s.spec.z+offsetZ
        const approaching=v&&!v.skate
          ?vehicleGap(v,x,z)<(contactRadius(v)+.08)**2&&vehicleGap(v,x,z)<vehicleGap(v,s.x+offsetX,z)
          :Math.hypot(px-q.x,pz-s.spec.z)<.74&&Math.abs(px-q.x)<Math.abs(px-s.x)
        if(approaching||world?.blocked?.(x,z,.21)){
          s.wait+=dt
          if(s.wait>(v&&!v.skate?3.2:1.15)){s.dir=-s.dir;s.wait=0}
        }else{
          s.wait=0;s.clock+=step;s.x=q.x;pose=q
          if(p)p.x=x
        }
      }
      let speed=Math.abs(s.x-before)/dt
      const looking=p?.focus||speaking||watch||s.wait
      let angle=looking?Math.atan2(px-s.x,s.spec.z-pz):
        speed>.001?Math.sign(s.x-before)*PI*.5:pose.pause!=null?PI:pose.angle*s.dir
      const d2 = hasPlayer ? (px - s.x) * (px - s.x) + (pz - s.spec.z) * (pz - s.spec.z) : 100
      const show = d2 <= FAR_CULL_D2
      s.actor.root.visible = show
      if (!show) {s.nextPose=0;continue}
      const y=groundAt(s.spec,s.x)
      s.actor.root.position.set(s.x,y,s.spec.z)
      if(p)p.groundY=y
      if(react(s,game,dt,time))continue
      if(p?.returning){
        speed=s.recoverySpeed||0
        if(speed)angle=-s.recoveryYaw
      }
      if (s.actor.setHeadLod) s.actor.setHeadLod(d2 < HEAD_LOD_D2, false)
      s.angle=snap?angle:s.angle+wrapAngle(angle-s.angle)*(1-Math.exp(-dt*6.5))
      s.phase+=phaseDelta(dt,speed,s.actor.root.scale.x)
      s.actor.root.rotation.y=-s.angle
      if(p)p.angle=-s.angle
      const atSea=pose.pause!=null&&pose.pause<.93&&day&&!looking
      const photo=attentive&&!p?.returning&&near>2&&(atSea||watch)&&cos(s.angle-angle)>.93
      const activity=photo?'photo':null
      if(!snap&&time<s.nextPose&&activity===p?.activity&&!disturbed&&!speaking)continue
      s.nextPose=time+(d2<144?0:d2<576?1/30:1/15)
      if(p)p.activity=activity
      if(!photo||s.lift==null)s.lift=time
      const gesture=Math.max(0,Math.min(1,(time-(s.lift??time))*3.4,atSea?(.93-pose.pause)*7:1))
      lifeProps(s.actor,activity)
      s.actor.pose(time,s.phase,speed,false,0,false,0,0,0,{bump:p?.bump,islandActivity:activity,gesture})
      s.actor.perform(time,s.phase,speed,{i:s.spec.index,talk:speaking})
    }
  }

  // Initialize poses & fishing lines immediately.
  update(0, 0, -10)
  lastTime = -1

  return update
}
