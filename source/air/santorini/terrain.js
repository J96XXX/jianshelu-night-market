import * as T from 'three'
import {clamp,chunkCoordinate,chunkManifest,hash2,noise2,normalizeConfig,smoothstep} from './config.js'

// The profile is deliberately analytic. It gives the streamer a collision
// answer before a visual tile has been loaded and keeps the island reproducible
// without a height-map download.
export function santoriniHeight(x,z,config=normalizeConfig()){
  const edge=Math.min(x-config.bounds.minX,config.bounds.maxX-x,z-config.bounds.minZ,config.bounds.maxZ-z)
  const rim=smoothstep(0,28,edge)
  const plateau=15+6*noise2(x*.034,z*.031,config.seed)+2.4*Math.sin(x*.018+z*.009)
  const caldera=Math.hypot((x-34)*.82,(z+4)*.72)
  const bowl=7.5*(1-smoothstep(54,132,caldera))
  const ridge=4.2*Math.sin((x+z)*.061)+2.1*noise2(x*.11+7,z*.09-4,config.seed+19)
  const shore=-2.6+2.1*noise2(x*.08,z*.08,config.seed+7)
  return clamp(shore+(plateau+ridge-bowl-shore)*rim,-4,34)
}

export function santoriniSurface(x,z,config=normalizeConfig()){
  const h=santoriniHeight(x,z,config)
  const inBounds=x>=config.bounds.minX&&x<=config.bounds.maxX&&z>=config.bounds.minZ&&z<=config.bounds.maxZ
  if(!inBounds)return undefined
  const road=Math.abs(x-10)<3.2||Math.abs(z-24)<3.2
  return {kind:road?'alley':'terrain',y:road?h+.06:h,walkable:true}
}

function terrainMaterial(seed){
  const color=new T.Color(0xd1b48d)
  color.offsetHSL((hash2(seed,11,seed)-.5)*.02,0,.02)
  return new T.MeshStandardMaterial({color,roughness:.94,metalness:0})
}

export function buildTerrainChunk(chunk,config=normalizeConfig(),sampleCount=9){
  const nx=Math.max(3,Math.floor(sampleCount)),nz=nx
  const width=chunk.maxX-chunk.minX,depth=chunk.maxZ-chunk.minZ
  const positions=new Float32Array(nx*nz*3),indices=[]
  for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
    const i=z*nx+x,px=chunk.minX+width*x/(nx-1),pz=chunk.minZ+depth*z/(nz-1)
    positions[i*3]=px;positions[i*3+1]=santoriniHeight(px,pz,config);positions[i*3+2]=pz
  }
  for(let z=0;z<nz-1;z++)for(let x=0;x<nx-1;x++){
    const a=z*nx+x,b=a+1,c=a+nx,d=c+1
    indices.push(a,c,b,b,c,d)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox()
  const mesh=new T.Mesh(geometry,terrainMaterial(config.seed+chunk.cx*17+chunk.cz*31))
  mesh.name=`圣托里尼 · 地形 ${chunk.id}`
  mesh.userData.chunk=chunk.id
  return mesh
}

export function createTerrain(options={}){
  const config=normalizeConfig(options)
  const chunks=chunkManifest(config)
  return {
    config,
    chunks,
    heightAt:(x,z)=>santoriniHeight(x,z,config),
    surfaceAt:(x,z)=>santoriniSurface(x,z,config),
    chunkAt:(x,z)=>{
      const {cx,cz}=chunkCoordinate(x,z,config)
      return chunks.find(c=>c.cx===cx&&c.cz===cz)
    },
    buildChunk:chunk=>buildTerrainChunk(chunk,config),
    dispose(){}
  }
}

export const terrainHeight=santoriniHeight
