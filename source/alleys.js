import * as T from 'three'
import {chunkCoordinate,normalizeConfig} from './config.js'
import {santoriniHeight} from './terrain.js'

function edge(id,a,b,width,config){
  const x=(a.x+b.x)/2,z=(a.z+b.z)/2
  const {cx,cz}=chunkCoordinate(x,z,config)
  return {id,a:{...a},b:{...b},width,chunkX:cx,chunkZ:cz,chunkId:`santorini-${cx}-${cz}`,
    length:Math.hypot(b.x-a.x,b.z-a.z),angle:Math.atan2(b.z-a.z,b.x-a.x)}
}

export function generateAlleys(options={}){
  const config=normalizeConfig(options),{minX,maxX,minZ,maxZ}=config.bounds
  const nodes=[
    {id:'entrance',x:minX+5,z:(minZ+maxZ)/2},
    {id:'piazza',x:10,z:24},
    {id:'caldera',x:78,z:24},
    {id:'chapel',x:78,z:-62},
    {id:'harbor',x:10,z:-120},
    {id:'terrace',x:-98,z:-88},
    {id:'west',x:minX+12,z:-18},
    {id:'north',x:24,z:maxZ-18}
  ]
  const nodeById=new Map(nodes.map(n=>[n.id,n]))
  const links=[
    ['entrance','west'],['west','terrace'],['west','piazza'],['piazza','caldera'],
    ['piazza','harbor'],['caldera','chapel'],['chapel','north'],['terrace','harbor'],
    ['harbor','entrance']
  ]
  const segments=links.map(([a,b],i)=>edge(`alley-${i}`,nodeById.get(a),nodeById.get(b),2.35,config))
  const graph=new Map(nodes.map(n=>[n.id,[]]))
  for(const segment of segments){
    graph.get(segment.a.id).push({to:segment.b.id,segment:segment.id})
    graph.get(segment.b.id).push({to:segment.a.id,segment:segment.id})
  }
  return {config,nodes,segments,graph,nodeById}
}

function stoneMaterial(seed){
  const tone=0x8e8b80+(seed%5)*0x030303
  return new T.MeshStandardMaterial({color:tone,roughness:1,metalness:0})
}

export function buildAlleySegment(segment,config,seed=1){
  const group=new T.Group();group.name=`圣托里尼 · 石板巷 ${segment.id}`
  const y=santoriniHeight((segment.a.x+segment.b.x)/2,(segment.a.z+segment.b.z)/2,config)+.08
  const slabWidth=segment.width/3
  const count=Math.max(1,Math.ceil(segment.length/3.5))
  const step=segment.length/count
  for(let i=0;i<count;i++){
    const t=(i+.5)/count
    const x=segment.a.x+(segment.b.x-segment.a.x)*t
    const z=segment.a.z+(segment.b.z-segment.a.z)*t
    const slab=new T.Mesh(new T.BoxGeometry(Math.max(1,step-.08),.16,slabWidth),stoneMaterial(seed+i))
    slab.position.set(x,y,z)
    slab.rotation.y=-segment.angle
    slab.name='stone-slab'
    slab.userData.surface='stone'
    group.add(slab)
  }
  return group
}

export function createAlleys(options={}){
  const data=generateAlleys(options),byChunk=new Map()
  for(const segment of data.segments){
    if(!byChunk.has(segment.chunkId))byChunk.set(segment.chunkId,[])
    byChunk.get(segment.chunkId).push(segment)
  }
  return {...data,byChunk,buildChunk(id){
    const group=new T.Group();group.name=`圣托里尼 · 巷道块 ${id}`
    for(const segment of byChunk.get(id)||[])group.add(buildAlleySegment(segment,data.config,segment.id.length))
    return group
  },route(from,to){
    if(!data.graph.has(from)||!data.graph.has(to))return []
    const queue=[from],previous=new Map([[from,null]])
    for(let i=0;i<queue.length;i++){
      const current=queue[i];if(current===to)break
      for(const next of data.graph.get(current))if(!previous.has(next.to)){
        previous.set(next.to,{node:current,segment:next.segment});queue.push(next.to)
      }
    }
    if(!previous.has(to))return []
    const path=[]
    for(let current=to;current!==from;){const step=previous.get(current);path.unshift(step.segment);current=step.node}
    return path
  },dispose(){}}
}
