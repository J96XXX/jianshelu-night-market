import * as T from 'three'
import {chunkCoordinate,hash2,normalizeConfig} from './config.js'
import {santoriniHeight} from './terrain.js'

const WALL=0xf4eee1,ROOF=0x2a6fd0,TRIM=0x174f9b

function choose(seed,index){return hash2(seed,index,seed*3+17)}

// Compact footprints keep the visual language dense while leaving room for
// the alley graph. The same seed produces the same district on every client.
export function generateBuildings(options={}){
  const config=normalizeConfig(options),out=[]
  const rows=6,cols=8
  const spanX=(config.bounds.maxX-config.bounds.minX)/cols
  const spanZ=(config.bounds.maxZ-config.bounds.minZ)/rows
  let index=0
  for(let rz=0;rz<rows;rz++)for(let cx=0;cx<cols;cx++){
    const u=choose(config.seed,index++),v=choose(config.seed,index++)
    const x=config.bounds.minX+(cx+.5)*spanX+(u-.5)*Math.min(10,spanX*.17)
    const z=config.bounds.minZ+(rz+.5)*spanZ+(v-.5)*Math.min(9,spanZ*.17)
    const sx=10+choose(config.seed,index++)*9,sz=8+choose(config.seed,index++)*8
    const height=5.4+choose(config.seed,index++)*4.6
    const dome=choose(config.seed,index++)>.27
    const {cx:chunkX,cz:chunkZ}=chunkCoordinate(x,z,config)
    out.push({id:`house-${rz}-${cx}`,x,z,y:santoriniHeight(x,z,config),sx,sz,height,
      roof:dome?'dome':'flat',chunkX,chunkZ,chunkId:`santorini-${chunkX}-${chunkZ}`,
      orientation:(choose(config.seed,index++)>.5?1:-1)*Math.PI/2,
      color:dome?ROOF:TRIM})
  }
  return out
}

function material(color,roughness=.9){return new T.MeshStandardMaterial({color,roughness,metalness:0})}

export function buildBuilding(building){
  const group=new T.Group()
  group.name=`圣托里尼 · 白墙 ${building.id}`
  group.position.set(building.x,building.y,building.z)
  group.rotation.y=building.orientation
  const wall=new T.Mesh(new T.BoxGeometry(building.sx,building.height,building.sz),material(WALL))
  wall.position.y=building.height/2
  wall.name='white-wall'
  wall.userData.surface='white-wall'
  group.add(wall)
  const roofHeight=Math.max(.18,building.height*.11)
  if(building.roof==='dome'){
    const radius=Math.min(building.sx,building.sz)*.46
    const dome=new T.Mesh(new T.SphereGeometry(radius,12,6,0,Math.PI*2,0,Math.PI/2),material(ROOF,.72))
    dome.position.y=building.height+radius*.02
    dome.name='blue-dome'
    dome.userData.surface='blue-roof'
    group.add(dome)
  }else{
    const roof=new T.Mesh(new T.BoxGeometry(building.sx+.35,roofHeight,building.sz+.35),material(TRIM,.76))
    roof.position.y=building.height+roofHeight/2
    roof.name='blue-roof'
    roof.userData.surface='blue-roof'
    group.add(roof)
  }
  const door=new T.Mesh(new T.BoxGeometry(Math.min(1.6,building.sx*.16),Math.min(2.5,building.height*.48),.12),material(TRIM,.8))
  door.position.set(0,Math.min(1.25,building.height*.24),building.sz/2+.07)
  door.name='blue-door';group.add(door)
  return group
}

export function createArchitecture(options={}){
  const config=normalizeConfig(options),buildings=generateBuildings(config)
  const byChunk=new Map()
  for(const building of buildings){
    if(!byChunk.has(building.chunkId))byChunk.set(building.chunkId,[])
    byChunk.get(building.chunkId).push(building)
  }
  return {config,buildings,byChunk,buildChunk(id){
    const group=new T.Group();group.name=`圣托里尼 · 建筑块 ${id}`
    for(const building of byChunk.get(id)||[])group.add(buildBuilding(building))
    return group
  },dispose(){}}
}
