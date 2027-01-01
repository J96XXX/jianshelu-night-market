import * as T from 'three'
import {chunkCoordinate,normalizeConfig} from './config.js'
import {santoriniHeight} from './terrain.js'

const ROLES=[
  ['maria','玛丽亚','陶艺店主',14,22,'piazza'],
  ['nikos','尼科斯','渔夫',-72,-102,'terrace'],
  ['elena','埃琳娜','观景台摄影师',88,-58,'chapel'],
  ['theo','西奥','巷道信使',-120,-18,'west'],
  ['yannis','扬尼斯','港湾咖啡师',12,-118,'harbor'],
  ['sofia','索菲亚','蓝顶教堂管理员',76,-64,'chapel'],
  ['dimitri','迪米特里','石匠',-14,76,'north'],
  ['katerina','卡特里娜','集市摊主',132,22,'caldera']
]

export function generateNpcPoints(options={}){
  const config=normalizeConfig(options)
  return ROLES.map(([id,name,role,x,z,anchor],index)=>{
    const {cx,cz}=chunkCoordinate(x,z,config)
    return {id,name,role,anchor,index,x,z,y:santoriniHeight(x,z,config)+.04,
      chunkX:cx,chunkZ:cz,chunkId:`santorini-${cx}-${cz}`,
      interactionRadius:2.25,spawnRadius:5,availability:['day','dusk','night'][index%3],
      dialogueKey:`santorini.${id}`}
  })
}

function markerMaterial(index){return new T.MeshStandardMaterial({color:index%2?0x1d68c1:0xe9c46a,roughness:.72})}

export function buildNpcMarkers(points){
  const group=new T.Group();group.name='圣托里尼 · NPC 点位'
  for(const point of points){
    const marker=new T.Mesh(new T.ConeGeometry(.22,.65,6),markerMaterial(point.index))
    marker.position.set(point.x,point.y+.32,point.z)
    marker.name=`npc-${point.id}`
    marker.userData={npcId:point.id,role:point.role,interactionRadius:point.interactionRadius}
    group.add(marker)
  }
  return group
}

export function createNpcPoints(options={}){
  const config=normalizeConfig(options),points=generateNpcPoints(config),byChunk=new Map()
  for(const point of points){
    if(!byChunk.has(point.chunkId))byChunk.set(point.chunkId,[])
    byChunk.get(point.chunkId).push(point)
  }
  return {config,points,byChunk,find(id){return points.find(point=>point.id===id)},
    buildChunk(id,visible=false){
      const chunkPoints=byChunk.get(id)||[]
      return visible?buildNpcMarkers(chunkPoints):new T.Group()
    },dispose(){}}
}

export const npcPoints=generateNpcPoints
