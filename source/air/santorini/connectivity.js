import * as T from 'three'
import {normalizeConfig,chunkCoordinate} from './config.js'

function rotateLocal(x,z,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return {x:c*x-s*z,z:s*x+c*z}
}

export function createConnectivity(options={}){
  const config=normalizeConfig(options),yaw=Number(options.yaw)||0
  const {minX,maxX,minZ,maxZ}=config.bounds
  const localPortals=[
    {id:'mainland',kind:'existing-map',x:minX+3,z:(minZ+maxZ)/2,radius:7,heading:0,
      target:options.mainlandTarget||'existing-map'},
    {id:'harbor',kind:'waterfront',x:maxX-5,z:minZ+28,radius:6,heading:Math.PI/2,
      target:options.harborTarget||'santorini-harbor'},
    {id:'ridge',kind:'existing-map',x:24,z:maxZ-4,radius:6,heading:Math.PI,
      target:options.ridgeTarget||'existing-map'}
  ]
  const toWorld=point=>{
    const p=rotateLocal(Number(point.x)||0,Number(point.z)||0,yaw)
    return {x:config.origin.x+p.x,y:config.origin.y+(Number(point.y)||0),z:config.origin.z+p.z}
  }
  const toLocal=point=>{
    const dx=(Number(point.x)||0)-config.origin.x,dz=(Number(point.z)||0)-config.origin.z
    const p=rotateLocal(dx,dz,-yaw)
    return {x:p.x,y:(Number(point.y)||0)-config.origin.y,z:p.z}
  }
  const portals=localPortals.map(portal=>({...portal,world:toWorld(portal)}))
  const callbacks={onEnter:options.onEnter,onExit:options.onExit}
  const api={config,yaw,portals,entry:portals[0],toWorld,toLocal,
    nearestPortal(point,maxDistance=Infinity){
      const local=toLocal(point),query=new T.Vector2(local.x,local.z)
      let best,dist=maxDistance
      for(const portal of portals){
        const d=query.distanceTo(new T.Vector2(portal.x,portal.z))
        if(d<=portal.radius&&d<dist){best=portal;dist=d}
      }
      return best
    },
    spawn(portalId='mainland',side='district'){
      const portal=portals.find(item=>item.id===portalId)||portals[0]
      const direction={x:Math.cos(portal.heading),y:0,z:Math.sin(portal.heading)}
      const local={x:portal.x-direction.x*1.5,z:portal.z-direction.z*1.5,y:0}
      if(side==='existing-map')local.x=portal.x+direction.x*1.5,local.z=portal.z+direction.z*1.5
      const world=toWorld(local)
      return {...world,portal:portal.id,chunk:chunkCoordinate(local.x,local.z,config)}
    },
    transfer(portalId,context={}){
      const portal=portals.find(item=>item.id===portalId)
      if(!portal)throw new RangeError(`Unknown Santorini portal: ${portalId}`)
      const payload={portal:portal.id,target:portal.target,position:toWorld({x:portal.x,z:portal.z}),context}
      const callback=portal.kind==='existing-map'?callbacks.onExit:callbacks.onEnter
      if(typeof callback==='function')callback(payload)
      return payload
    },
    routeTo(portalId){
      const portal=portals.find(item=>item.id===portalId)
      if(!portal)return []
      return [api.entry.id,portal.id].filter((value,index,array)=>array.indexOf(value)===index)
    }
  }
  return api
}

export const connectToExistingMap=createConnectivity
