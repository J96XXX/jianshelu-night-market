import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createRig} from '../flight/index.js'

test('MSAA tip pixel with only a subsample inside used to feed a negative base into pow',()=>{
 // One projected tip triangle. UV.y = 0 on the short bottom edge.
 const a=new T.Vector3(0,.6,0),b=new T.Vector3(1,.6,0),c=new T.Vector3(.5,12,0)
 const uv=p=>T.Triangle.getBarycoord(p,a,b,c,new T.Vector3()).z
 const centre=uv(new T.Vector3(.5,.5,0)),sample=uv(new T.Vector3(.75,.75,0))
 assert.ok(sample>0&&centre<0)
 assert.ok(Number.isNaN(centre**1.75))
 const root=new T.Scene(),rig=createRig(root,{})
 let count=0
 root.traverse(o=>{
   if(!o.isMesh||!o.material.transparent)return
   count++
   const {vertexShader,fragmentShader,depthWrite,blending}=o.material
   for(const s of [vertexShader,fragmentShader])assert.match(s,/centroid varying vec2 st/)
   assert.match(fragmentShader,/float y=clamp\(st.y,0\.,1\.\)/)
   assert.match(fragmentShader,/pow\(y,1\.75\)/)
   assert.equal(depthWrite,false)
   assert.equal(blending,T.AdditiveBlending)
   for(const v of [centre,sample,0,1,1.03])assert.ok(Number.isFinite(T.MathUtils.clamp(v,0,1)**1.75))
 })
 assert.equal(count,4)
 rig.dispose()
})
