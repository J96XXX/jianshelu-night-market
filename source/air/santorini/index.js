import * as T from 'three'
import {asPosition,disposeObject,normalizeConfig} from './config.js'
import {createTerrain,santoriniHeight,santoriniSurface} from './terrain.js'
import {createArchitecture,generateBuildings} from './architecture.js'
import {createAlleys,generateAlleys} from './alleys.js'
import {createNpcPoints,generateNpcPoints} from './npcs.js'
import {createConnectivity,connectToExistingMap} from './connectivity.js'
import {createChunkStreamer} from './streaming.js'

function parseArguments(rootOrOptions,maybeOptions){
  if(rootOrOptions?.isObject3D)return {root:rootOrOptions,options:maybeOptions||{}}
  const options=rootOrOptions&&typeof rootOrOptions==='object'?rootOrOptions:{}
  return {root:options.root?.isObject3D?options.root:new T.Group(),options}
}

export function createSantoriniDistrict(rootOrOptions,maybeOptions){
  const {root,options}=parseArguments(rootOrOptions,maybeOptions)
  const config=normalizeConfig(options)
  const terrain=createTerrain(config)
  const architecture=createArchitecture(config)
  const alleys=createAlleys(config)
  const npcs=createNpcPoints(config)
  const connectivity=createConnectivity(options)
  const district=new T.Group()
  district.name='圣托里尼白蓝海岛新区'
  district.position.set(config.origin.x,config.origin.y,config.origin.z)
  root.add(district)
  const markerMode=!!options.showNpcMarkers
  const streamer=createChunkStreamer({root:district,chunks:terrain.chunks,config,
    activeRadius:config.activeRadius,prefetchRadius:config.prefetchRadius,
    maxLoadsPerUpdate:config.maxLoadsPerUpdate,maxResident:options.maxResident,
    loadChunk(chunk){
      const group=new T.Group();group.name=chunk.id;group.userData={chunkId:chunk.id,bounds:chunk}
      group.add(terrain.buildChunk(chunk),architecture.buildChunk(chunk.id),alleys.buildChunk(chunk.id))
      const npc=npcs.buildChunk(chunk.id,markerMode)
      if(npc.children.length)group.add(npc)
      return group
    },unloadChunk:disposeObject})
  let disposed=false,lastStatus={loaded:0,unloaded:0,active:[],queued:[]}
  const localPoint=value=>{
    if(value?.space==='local')return asPosition(value)
    return new T.Vector3(...Object.values(connectivity.toLocal(asPosition(value))))
  }
  function surfaceAt(x,z){
    const point=connectivity.toLocal({x,y:0,z})
    const surface=santoriniSurface(point.x,point.z,config)
    return surface&&{...surface,x:point.x,z:point.z,world:connectivity.toWorld({x:point.x,y:surface.y,z:point.z})}
  }
  const api={
    root:district,config,terrain,architecture,alleys,npcs,connectivity,streamer,
    chunks:terrain.chunks,buildings:architecture.buildings,npcPoints:npcs.points,
    heightAt:(x,z)=>santoriniHeight(x,z,config),
    surfaceAt,
    update(focus,dt=0){
      if(disposed)return {...lastStatus,disposed:true,dt}
      const local=localPoint(focus||{x:config.origin.x,z:config.origin.z})
      lastStatus=streamer.update(local)
      return {...lastStatus,dt,focus:{x:local.x,y:local.y,z:local.z}}
    },
    spawnNpc(id,space='world'){
      const point=npcs.find(id);if(!point)return undefined
      if(space==='local')return {...point}
      return {...point,world:connectivity.toWorld(point)}
    },
    nearestPortal(point,maxDistance){return connectivity.nearestPortal(point,maxDistance)},
    stats(){return {chunks:terrain.chunks.length,buildings:architecture.buildings.length,
      npcs:npcs.points.length,loaded:streamer.loaded.size,queued:streamer.pending.size,
      active:streamer.active.size}},
    dispose(){
      if(disposed)return
      disposed=true;streamer.dispose();root.remove(district)
    }
  }
  return api
}

export {createTerrain,santoriniHeight,santoriniSurface,createArchitecture,generateBuildings,
  createAlleys,generateAlleys,createNpcPoints,generateNpcPoints,createConnectivity,connectToExistingMap,
  createChunkStreamer}

export const createDistrict=createSantoriniDistrict
