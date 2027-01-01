import {asPosition,chunkCoordinate,disposeObject} from './config.js'

function distanceSquared(a,b){const dx=a.cx-b.cx,dz=a.cz-b.cz;return dx*dx+dz*dz}

// Synchronous chunk loading keeps the game loop deterministic. The loader is
// still called lazily and bounded per update, so a host can replace it with an
// asset-worker implementation without changing this contract.
export function createChunkStreamer({root,chunks,loadChunk,unloadChunk=disposeObject,
  config,activeRadius=1,prefetchRadius=1,maxLoadsPerUpdate=3,maxResident=Infinity}={}){
  if(!root||typeof root.add!=='function')throw new TypeError('Santorini streamer needs a Three group')
  const manifest=Array.isArray(chunks)?chunks.slice():[]
  const byId=new Map(manifest.map(chunk=>[chunk.id,chunk]))
  const loaded=new Map(),pending=new Set()
  const state={focus:{cx:0,cz:0},active:new Set(),desired:new Set(),loaded,queued:pending,disposed:false}
  const radius=Math.max(0,Math.floor(Number(activeRadius)||0))
  const prefetch=Math.max(radius,Math.floor(Number(prefetchRadius)||0))
  const budget=Math.max(1,Math.floor(Number(maxLoadsPerUpdate)||1))

  function wanted(center,range){
    const output=[]
    for(const chunk of manifest){
      const d=distanceSquared(chunk,center)
      if(Math.max(Math.abs(chunk.cx-center.cx),Math.abs(chunk.cz-center.cz))<=range)
        output.push({chunk,d})
    }
    output.sort((a,b)=>a.d-b.d||a.chunk.id.localeCompare(b.chunk.id))
    return output
  }
  function setVisibility(active){
    for(const [id,entry] of loaded){
      if(entry.object)entry.object.visible=active.has(id)
    }
  }
  function unload(id){
    const entry=loaded.get(id);if(!entry)return false
    loaded.delete(id)
    if(entry.object?.parent===root)root.remove(entry.object)
    if(typeof unloadChunk==='function')unloadChunk(entry.object,entry.chunk)
    return true
  }
  function load(chunk){
    pending.delete(chunk.id)
    if(loaded.has(chunk.id)||typeof loadChunk!=='function')return false
    const object=loadChunk(chunk)
    if(object){root.add(object);object.visible=state.active.has(chunk.id)}
    loaded.set(chunk.id,{chunk,object})
    return true
  }
  function update(focus){
    if(state.disposed)return {loaded:0,unloaded:0,active:[],queued:[]}
    const p=asPosition(focus),center=chunkCoordinate(p.x,p.z,config)
    state.focus=center
    const activeList=wanted(center,radius),desiredList=wanted(center,prefetch)
    state.active=new Set(activeList.map(item=>item.chunk.id))
    state.desired=new Set(desiredList.map(item=>item.chunk.id))
    for(const item of desiredList)if(!loaded.has(item.chunk.id))pending.add(item.chunk.id)
    for(const id of [...pending])if(!state.desired.has(id))pending.delete(id)
    let loadedNow=0
    for(const item of desiredList){
      if(loadedNow>=budget)break
      if(pending.has(item.chunk.id)){load(item.chunk);loadedNow++}
    }
    let unloaded=0
    for(const [id] of [...loaded])if(!state.desired.has(id)){if(unload(id))unloaded++}
    if(Number.isFinite(maxResident)&&loaded.size>maxResident){
      const candidates=[...loaded.values()].sort((a,b)=>distanceSquared(b.chunk,center)-distanceSquared(a.chunk,center))
      for(const entry of candidates)if(loaded.size>maxResident&&!state.active.has(entry.chunk.id)){if(unload(entry.chunk.id))unloaded++}
    }
    setVisibility(state.active)
    return {loaded:loadedNow,unloaded,active:[...state.active],queued:[...pending]}
  }
  function dispose(){
    if(state.disposed)return
    state.disposed=true;pending.clear()
    for(const id of [...loaded.keys()])unload(id)
    loaded.clear()
  }
  return {manifest,update,dispose,unload,get loaded(){return loaded},get pending(){return pending},get active(){return state.active},get focus(){return state.focus}}
}
