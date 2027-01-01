import * as T from 'three'

export const DEFAULT_CONFIG=Object.freeze({
  seed:20270101,
  bounds:Object.freeze({minX:-256,maxX:256,minZ:-192,maxZ:192}),
  chunkSize:64,
  activeRadius:1,
  prefetchRadius:1,
  maxLoadsPerUpdate:3,
  showNpcMarkers:false,
  origin:Object.freeze({x:0,y:0,z:0})
})

export function normalizeConfig(options={}){
  const source=options&&typeof options==='object'?options:{}
  const rawBounds={...DEFAULT_CONFIG.bounds,...(source.bounds||{})}
  if(!(rawBounds.maxX>rawBounds.minX)||!(rawBounds.maxZ>rawBounds.minZ))
    throw new RangeError('Santorini bounds must have positive width and depth')
  const bounds={
    minX:Number(rawBounds.minX),maxX:Number(rawBounds.maxX),
    minZ:Number(rawBounds.minZ),maxZ:Number(rawBounds.maxZ)
  }
  if(!(bounds.maxX>bounds.minX)||!(bounds.maxZ>bounds.minZ))
    throw new RangeError('Santorini bounds must have positive width and depth')
  const requestedChunk=Number(source.chunkSize??DEFAULT_CONFIG.chunkSize)
  const chunkSize=Number.isFinite(requestedChunk)?Math.max(8,requestedChunk):DEFAULT_CONFIG.chunkSize
  const origin=source.origin||DEFAULT_CONFIG.origin
  return {
    seed:Number.isFinite(Number(source.seed))?Number(source.seed):DEFAULT_CONFIG.seed,
    bounds,chunkSize,
    activeRadius:Math.max(0,Math.floor(Number(source.activeRadius??DEFAULT_CONFIG.activeRadius))),
    prefetchRadius:Math.max(0,Math.floor(Number(source.prefetchRadius??DEFAULT_CONFIG.prefetchRadius))),
    maxLoadsPerUpdate:Math.max(1,Math.floor(Number(source.maxLoadsPerUpdate??DEFAULT_CONFIG.maxLoadsPerUpdate))),
    showNpcMarkers:!!(source.showNpcMarkers??DEFAULT_CONFIG.showNpcMarkers),
    origin:{x:Number(origin.x||0),y:Number(origin.y||0),z:Number(origin.z||0)}
  }
}

export function clamp(value,low,high){return Math.max(low,Math.min(high,value))}
export function smoothstep(edge0,edge1,value){
  if(edge0===edge1)return value<edge0?0:1
  const t=clamp((value-edge0)/(edge1-edge0),0,1)
  return t*t*(3-2*t)
}

// A small integer hash keeps every generated island stable across reloads.
export function hash2(i,j,seed=DEFAULT_CONFIG.seed){
  let n=(Math.imul(i|0,374761393)+Math.imul(j|0,668265263)+Math.imul(seed|0,1442695041))|0
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}

export function noise2(x,z,seed=DEFAULT_CONFIG.seed){
  const ix=Math.floor(x),iz=Math.floor(z),u=smoothstep(0,1,x-ix),v=smoothstep(0,1,z-iz)
  const a=hash2(ix,iz,seed),b=hash2(ix+1,iz,seed),c=hash2(ix,iz+1,seed),d=hash2(ix+1,iz+1,seed)
  return (a+(b-a)*u)+(c+(d-c)*u-(a+(b-a)*u))*v
}

export function chunkCoordinate(x,z,config){
  const cx=Math.floor((x-config.bounds.minX)/config.chunkSize)
  const cz=Math.floor((z-config.bounds.minZ)/config.chunkSize)
  return {cx,cz}
}

export function chunkId(cx,cz){return `santorini-${cx}-${cz}`}

export function chunkBounds(cx,cz,config){
  const minX=config.bounds.minX+cx*config.chunkSize
  const minZ=config.bounds.minZ+cz*config.chunkSize
  return {id:chunkId(cx,cz),cx,cz,minX,minZ,
    maxX:Math.min(config.bounds.maxX,minX+config.chunkSize),
    maxZ:Math.min(config.bounds.maxZ,minZ+config.chunkSize)}
}

export function chunkManifest(config){
  const width=Math.ceil((config.bounds.maxX-config.bounds.minX)/config.chunkSize)
  const depth=Math.ceil((config.bounds.maxZ-config.bounds.minZ)/config.chunkSize)
  const out=[]
  for(let cz=0;cz<depth;cz++)for(let cx=0;cx<width;cx++)out.push(chunkBounds(cx,cz,config))
  return out
}

export function pointInBounds(x,z,config){
  return x>=config.bounds.minX&&x<=config.bounds.maxX&&z>=config.bounds.minZ&&z<=config.bounds.maxZ
}

export function asPosition(value){
  if(value?.isVector3)return value
  if(value?.position?.isVector3)return value.position
  if(value?.position)return new T.Vector3(Number(value.position.x)||0,Number(value.position.y)||0,Number(value.position.z)||0)
  return new T.Vector3(Number(value?.x)||0,Number(value?.y)||0,Number(value?.z)||0)
}

export function disposeObject(object){
  object?.traverse?.(node=>{
    if(node.geometry?.dispose)node.geometry.dispose()
    const material=node.material
    if(Array.isArray(material))for(const item of material)item?.dispose?.()
    else material?.dispose?.()
  })
}
