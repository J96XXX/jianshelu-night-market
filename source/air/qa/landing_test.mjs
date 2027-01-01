import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {height} from './map.mjs'
import {island,spawn,bridgeX,islandZ,data} from '../../island.js'
import {portWall,coastWall,seam,onCoast} from '../../portGround.js'
import {street} from '../../passages.js'
import {architecture} from '../../islandArchitecture.js'
import {painter} from '../../islandDraw.js'
import {createExteriors} from '../props/index.js'
import {createTerrain} from '../terrain/index.js'
import {findPad,canReach} from '../recall.js'
import {survey} from '../terrain/survey.js'
import {walkSurface,landingSites} from '../landing.js'

const root=new T.Scene()
const terrain=createTerrain(root,{},height,true)
const city={harborCover:{group:new T.Group(),meshes:[]},coastExterior:[],chunks:[]}
const exteriors=createExteriors(root,city,{detail:{value:0}})
const probe=survey(terrain,exteriors,height)
const world={blocked:(x,z,r)=>island.wall(x,z,r)??(x>=seam?portWall(x,z,r):onCoast(x,z)?coastWall(x,z,r):street.blocked(x,z,r))}
const sites=landingSites(probe,world,{free:()=>true})
const request=(x,z,y=34,extra)=>sites.request({phase:'cruise',x,z,y,yaw:0,speed:0,...extra})

test('both guided spawns retain a walkable exit, original pier and bridge can be chosen independently',()=>{
 for(const p of [{x:144,z:102},spawn('arrival')]){
   const pad=sites.guided(p)
   assert.ok(pad,JSON.stringify(p))
   assert.equal(pad.exit.x,p.x)
   assert.equal(pad.exit.z,p.z)
   assert.ok(sites.valid(pad))
 }
 for(const [x,z,kind] of [[0,-86,'street'],[66,76,'street'],[144,93,'pier'],[bridgeX,395,'bridge'],[116,316,'platform'],[256,616,'platform']]){
   const pad=request(x,z)
   assert.equal(pad.kind,kind,JSON.stringify({x,z,pad}))
   assert.ok(sites.valid(pad))
 }
 const p=data.piers[0]
 const tip=request(bridgeX+p.p[0]+p.dir[0]*p.length,islandZ+p.p[1]+p.dir[1]*p.length)
 assert.equal(tip.kind,'pier',JSON.stringify(tip))
})
test('roof heights agree with the actual streamed architecture even on imported flat footprints',()=>{
 for(const b of data.buildings){
   if(b.style!=='flat')continue
   const x=bridgeX+b.p.reduce((t,p)=>t+p[0],0)/b.p.length
   const z=islandZ+b.p.reduce((t,p)=>t+p[1],0)/b.p.length
   const pad=[[2,0],[0,2],[-2,0],[0,-2],[0,0]].map(([u,v])=>request(x+u,z+v)).find(t=>t.kind==='roof')
   if(!pad)continue
   const {batch}=painter(T),g=batch(),offshore=new T.Group(),cell=new T.Group()
   architecture(g,batch(),b,data.buildings.indexOf(b),data.level,false,data)
   const mesh=new T.Mesh(g.geo(),new T.MeshBasicMaterial({side:T.DoubleSide}))
   offshore.position.set(...data.origin)
   cell.add(mesh);offshore.add(cell);offshore.updateMatrixWorld()
   const cast=new T.Raycaster(new T.Vector3(pad.x,100,pad.z),new T.Vector3(0,-1,0))
   const roof=cast.intersectObject(mesh)[0]
   assert.ok(roof&&Math.abs(roof.point.y-pad.y)<.002)
   const streamed=survey(terrain,exteriors,height,offshore)
   streamed.sync()
   assert.ok(landingSites(streamed,world,{free:()=>true}).valid(pad))
   const p={...pad.exit}
   assert.ok(walkSurface(p,.2,0,pad,streamed)>.19)
   assert.ok(p.y>height(x,z)+2)
   return
 }
 assert.fail('no surveyed roof')
})
test('real mountain triangles give a landable patch and reject cliffs or trees',()=>{
 let flat=false,steep=false,trees=false
 for(let x=-110;x<-20;x+=4)for(let z=-235;z<0;z+=6){
   const q=probe.surface(x,z)
   if(q?.kind!=='ridge')continue
   const pad=request(x,z,q.y+24)
   if(!pad.reason)flat=true
   if(/坡度|不平/.test(pad.reason))steep=true
   if(/障碍/.test(pad.reason))trees=true
   if(flat&&steep&&trees)return
 }
 assert.fail(JSON.stringify({flat,steep,trees}))
})
test('open sea supports the hull without a walking exit; mixed shores refuse',()=>{
 const q=request(0,465,3.7,{speed:8})
 assert.equal(q.kind,'water')
 assert.ok(sites.valid(q)&&!q.exit)
 assert.match(request(107,316,6).reason,/水域/)
 assert.equal(request(116,316,5.2).kind,'platform')
 assert.equal(request(0,-86,3.7).kind,'street')
 assert.ok(!sites.afloat(bridgeX,395))
 assert.match(request(-221,465).reason,/地图/)
})
test('edges, excess speed, height, occupancy and unsafe dismount are denied',()=>{
 assert.match(request(108.6,316).reason,/悬空|高差/)
 assert.match(request(116,316,90).reason,/下降/)
 assert.match(request(116,316,4).reason,/上升/)
 assert.match(request(116,316,35,{speed:23}).reason,/制动/)
 const pad=request(0,-86)
 assert.ok(sites.valid(pad))
 world.people=[{x:pad.exit.x,z:pad.exit.z}]
 assert.equal(sites.valid(pad),false)
 world.people=[{x:pad.x+1,z:pad.z}]
 assert.match(request(0,-86).reason,/障碍/)
 world.people=[]
 const tiny=landingSites({surface:(x,z)=>Math.hypot(x,z)<1.6?{y:3,kind:'roof'}:undefined},world,{})
 assert.match(tiny.inspect(0,0,0).reason,/下机/)
})
test('walking cannot leave a platform, cut through the parked hull or teleport back to street datum',()=>{
 const pad=request(116,316)
 const p={...pad.exit}
 walkSurface(p,0,8,pad,probe)
 assert.ok(p.z<=pad.z-1.28)
 walkSurface(p,17,0,pad,probe)
 assert.ok(p.x>122&&p.x<124&&p.y>2.5)
})
test('recall can be reached on the street, coast, quay, bridge and island',()=>{
 const islandPad=spawn('arrival')
 for(const [x,z] of [[0,-86],[66,76],[144,93],[bridgeX,395],[islandPad.x,islandPad.z]]){
   const player={x,z,y:height(x,z)}
   const pad=findPad(player,0,null,probe,sites,world)
   assert.ok(pad&&sites.valid(pad)&&canReach(player,pad,probe.trace),JSON.stringify({player,pad}))
 }
})
