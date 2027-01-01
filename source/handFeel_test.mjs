import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {normalizeIntent,response,clipCameraArm,stepJump,joltRotation} from './handFeel.js'

test('touch intent has a quiet dead-zone and preserves full-ring speed',()=>{
  assert.deepEqual(normalizeIntent(.02,-.03),{x:0,y:0,magnitude:0})
  const q=normalizeIntent(1,0)
  assert.equal(q.x,1)
  assert.equal(q.y,0)
  assert.equal(q.magnitude,1)
  const diagonal=normalizeIntent(.8,.8)
  assert.ok(Math.hypot(diagonal.x,diagonal.y)<=1)
})

test('response converges without a frame-rate jump',()=>{
  const one=response(0,1,1,18)
  let many=0
  for(let i=0;i<30;i++)many=response(many,1,1/30,18)
  assert.ok(one>0&&one<1)
  assert.ok(Math.abs(one-many)<.02)
})

test('camera boom stops before a thin wall and never crosses it',()=>{
  const anchor=new T.Vector3(0,1.6,0),arm=new T.Vector3(0,0,-4)
  const wall=(x,z)=>z<-.92
  clipCameraArm(anchor,arm,wall,.1,.33)
  assert.ok(arm.z>-.94)
  assert.ok(arm.length()<4)
})

test('jump buffer survives one missed frame and coyote time expires',()=>{
  const j={buffer:.08,coyote:.105}
  assert.equal(stepJump(j,.016,false),true)
  const late={buffer:.08,coyote:.105}
  assert.equal(stepJump(late,.05,false),true)
  const expired={buffer:.02,coyote:.01}
  assert.equal(stepJump(expired,.02,false),false)
})

test('camera jolt is bounded and deterministic',()=>{
  const a=joltRotation(2.5,.3,-1),b=joltRotation(2.5,.3,-1)
  assert.deepEqual(a,b)
  assert.ok(Math.abs(a.yaw)<.004&&Math.abs(a.pitch)<.003)
})

import {clearFurnitureView} from './handFeel.js'
test('furniture transitions clear the nearest edge without pulling an unobstructed view inward',()=>{
 const eye={x:0,y:2,z:0,set(x,y,z){Object.assign(this,{x,y,z})}}
 const actor={x:3,y:0,z:0}
 const wall=(x,z,r)=>x<.42+r
 assert.ok(clearFurnitureView(eye,actor,wall))
 assert.ok(eye.x>=.525&&eye.x<.532&&eye.y===2&&eye.z===0)
 assert.equal(clearFurnitureView(eye,actor,wall),false)
 const shelf=(x,z,r,y)=>y>1.8-r
 assert.ok(clearFurnitureView(eye,actor,shelf))
 assert.ok(eye.y<=1.695&&eye.y>1.69)
 let calls=0
 assert.equal(clearFurnitureView(eye,actor,()=>{calls++;return true}),false)
 assert.equal(calls,33)
})
