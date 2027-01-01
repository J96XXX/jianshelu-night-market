import assert from 'node:assert/strict'
import * as T from 'three'
import {height} from './map.mjs'
import {airRoute} from '../index.js'

export function setup(start=true){
 globalThis.CHECK_GAME=true
 const elements=new Map(),down=new Set(),joy={x:0,y:0},notes=[]
 document.body={classList:{add(){},remove(){}}}
 document.getElementById=id=>{
   if(!elements.has(id))elements.set(id,{style:{},dataset:{}})
   return elements.get(id)
 }
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,1.66,.05,650),isle=new T.Group()
 const hero={root:new T.Group(),skin:{stride:(dt,d)=>d,update(){}}}
 scene.add(isle,hero.root)
 const city={scene,camera,compact:true,uniforms:{time:{value:0},night:{value:.4},rain:{value:0},
   surfaceDetail:{value:1},mist:{value:new T.Color()}},harborCover:{group:new T.Group(),meshes:[]},
   coastExterior:[],chunks:[],performanceStats:{budget:{streamMs:1}},renderFlight(){}}
 const player=hero.root.position.set(0,0,-98),state={time:2,player,yaw:0,pitch:.04,climate:{sky:{night:.4,hour:9,rain:0}},dialogue:{stop(){}},clearUse(){}}
 const world={people:[],blocked:()=>false,parkRig(site){this.parked=site}}
 const offshore={root:isle,synced:true,update(p,q){this.dest=q;return this.synced},prepare(){},show(){}}
 const air=airRoute({city,world,hero,contacts:{free:()=>true},height,offshore,state,down,joy,
   sound:{thrust(){},mute(){},reset(){},foot(){},note(...args){notes.push(args)}},hud:{toast(){}},muted:()=>false,
   move(x,z,a){player.set(x,height(x,z),z);state.yaw=player.a=a},holdGround(){},resetInput(){down.clear();joy.x=joy.y=0}})
 const run=n=>{for(let i=0;i<n&&(air.current||air.walking);i++)air.frame(.05,.05)}
 if(start){
   air.choose();air.press('Enter')
   for(let i=0;i<90;i++)air.onFoot(.05)
   air.press('KeyF');run(60)
   assert.equal(air.current.phase,'cruise')
 }
 const tick=n=>{for(let i=0;i<n;i++)air.onFoot(.05)}
 return {air,tick,down,joy,notes,player,state,city,offshore,hero,world,run,ui:document.getElementById}
}
