import {islandTurn} from './islandRoute.js'
import {bridgeX,bridgeEnd,bridgeStart,data,islandZ,spawn,stores,portals,games} from './island.js'
const dock={x:bridgeX,z:78},junction={x:bridgeX,z:855.45},duval={x:2.1,z:855.45}
export const toIsland=['西礁岛 · 杜瓦尔街',spawn('town').z,spawn('town').x]
export const toPort=['丰城港 · 桥头',dock.z,dock.x]
export const stops=[['群岛大桥 · 港端',portals[0]],['西礁岛 · 桥头',portals[1]],['杜瓦尔街',spawn('town')],
 ...games.map(q=>[({photo:'白塔观景台',surf:'西岸长滩',fishing:'帆船港 · 海钓',music:'杜瓦尔街北段'})[q.id],q])]

// Give directions via the two road junctions instead of pointing across
// the ocean. Local streets and walking piers are drawn from actual polylines.
export function crossingTurn(p,d,ride){
 const inChannel=p.z>=bridgeStart&&p.z<bridgeEnd&&Math.abs(p.x-bridgeX)<7
 const from=p.z>=bridgeEnd,to=d.z>=bridgeEnd
 if(!from&&!inChannel){
   if(!to&&d.z<bridgeStart+10)return
   if(!to&&Math.abs(d.x-bridgeX)>6)return
   if(Math.abs(p.x-bridgeX)>.95||p.z<74)return
   return to?junction:d
 }
 const onRamp=Math.abs(p.x-bridgeX)<(to?6:2.5)&&p.z<junction.z-(to?3:0)
 if(inChannel||onRamp){
   if(!to)return d.z>bridgeStart&&Math.abs(d.x-bridgeX)<6&&inChannel?d:dock
   return d.z<junction.z&&Math.abs(d.x-bridgeX)<6?d:junction
 }
 if(!to){
   if(Math.hypot(p.x-junction.x,p.z-junction.z)<2.5)return dock
   if(Math.abs(p.x-1.6)<1.3&&p.z>duval.z+3&&p.z<1234)return duval
   if(Math.abs(p.z-duval.z)<1.4&&p.x>=duval.x-1&&p.x<bridgeX)return junction
 }
 return islandTurn(p,to?d:junction,!!ride&&!ride.skate)
}

function polygon(c,p){
 c.beginPath()
 for(const [x,z] of p)c.lineTo(x,z)
 c.closePath();c.fill()
}
// Paint the static street atlas on the approach instead of issuing all
// building paths the first time the shoreline enters the radar.
let plan,paint,complete=false
export function advancePlan(){
 if(complete)return true
 paint??=islandPlan()
 complete=paint.next().done
 if(complete)paint=null
 return complete
}
function *islandPlan(){
 const canvas=plan=document.createElement('canvas')
 canvas.width=canvas.height=1200
 const c=canvas.getContext('2d')
 c.scale(2,2);c.translate(300,300)
 c.fillStyle='#d8b87c';polygon(c,data.shore)
 c.fillStyle='#51795d';polygon(c,data.shore.map(([x,z])=>[x*.89,z*.89]))
 c.lineCap=c.lineJoin='round'
 let n=0
 for(const r of data.roads){
   if(++n%12===0)yield
   c.beginPath()
   for(const [x,z] of r.p)c.lineTo(x,z)
   c.strokeStyle=r.type==='main'?'#e3dabb':'#b2b7ab';c.lineWidth=r.w;c.stroke()
 }
 c.fillStyle='#263442'
 for(const b of data.buildings){
   if(++n%32===0)yield
   polygon(c,b.p)
 }
 for(const {p:[x,z],dir:[u,v],length:l,head,w} of data.piers){
   const a=x+u*l,b=z+v*l
   c.strokeStyle='#f3cd85';c.lineWidth=w;c.beginPath()
   c.moveTo(x,z);c.lineTo(a,b);c.moveTo(a-v*head/2,b-u*head/2);c.lineTo(a+v*head/2,b+u*head/2);c.stroke()
 }
 c.fillStyle='#ffcf54'
 for(const q of stores)c.fillRect(q.x-bridgeX-1.4,q.z-islandZ-1.4,2.8,2.8)
 c.fillStyle='#73fbea'
 for(const q of games){c.beginPath();c.arc(q.x-bridgeX,q.z-islandZ,2.6,0,Math.PI*2);c.fill()}
 c.fillStyle='#fff';c.beginPath();c.arc(...data.light,4,0,Math.PI*2);c.fill()
}
const outline=data.bridge.profile.map(([s,,w])=>[bridgeX-w,s+bridgeStart])
for(let i=data.bridge.profile.length-1;i>=0;i--){
 const [s,,w]=data.bridge.profile[i]
 outline.push([bridgeX+w,s+bridgeStart])
}
export function drawBridge(ctx){
 ctx.fillStyle='#48586a'
 polygon(ctx,outline)
 ctx.fillStyle='#ffd57a'
 ctx.fillRect(bridgeX-.18,bridgeStart,.36,bridgeEnd-bridgeStart)
 for(const p of portals){
   ctx.beginPath();ctx.arc(p.x,p.z,2.2,0,Math.PI*2);ctx.fillStyle='#66fff0';ctx.fill()
 }
}
export function drawIsland(ctx,p,turn,world,ride){
 ctx.scale(2.45,2.45)
 ctx.translate(-p.x,-p.z)
 ctx.fillStyle='#235e75';ctx.fillRect(p.x-100,p.z-100,200,200)
 if(p.z>bridgeEnd-90){
   if(!plan)advancePlan()
   ctx.drawImage(plan,bridgeX-300,islandZ-300,600,600)
 }
 if(p.z<bridgeEnd+90)drawBridge(ctx)
 for(const q of world.people)if(q.islander&&!q.offDuty){
   ctx.fillStyle='#fff';ctx.fillRect(q.x-.55,q.z-.55,1.1,1.1)
 }
 for(const v of world.vehicles)if(v!==ride&&v.z>=bridgeStart){
   ctx.fillStyle='#b4caff';ctx.fillRect(v.x-1,v.z-1.5,2,3)
 }
 if(turn){
   ctx.strokeStyle='#ffe169';ctx.lineWidth=1
   ctx.beginPath();ctx.moveTo(p.x,p.z);ctx.lineTo(turn.x,turn.z);ctx.stroke()
 }
}
