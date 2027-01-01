import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSantoriniDistrict,createArchitecture,generateBuildings,createAlleys,createNpcPoints,
  createConnectivity,santoriniHeight} from './index.js'

test('seeded white-blue district data is stable and complete',()=>{
  const a=generateBuildings({seed:77}),b=generateBuildings({seed:77})
  assert.equal(a.length,48)
  assert.deepEqual(a.map(item=>[item.id,item.x,item.z,item.roof]),b.map(item=>[item.id,item.x,item.z,item.roof]))
  assert.ok(a.some(item=>item.roof==='dome'))
  const architecture=createArchitecture({seed:77})
  const group=architecture.buildChunk(a[0].chunkId)
  assert.ok(group.children.length>0)
  assert.ok(group.getObjectByName('white-wall'))
  assert.ok(group.getObjectByName('blue-dome')||group.getObjectByName('blue-roof'))
  for(const mesh of group.children.flatMap(item=>item.children))assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
  const alleys=createAlleys({seed:77}),npcs=createNpcPoints({seed:77})
  assert.equal(alleys.segments.length,9)
  assert.ok(alleys.route('entrance','chapel').length>0)
  assert.equal(npcs.points.length,8)
  assert.ok(npcs.points.every(point=>point.chunkId.startsWith('santorini-')))
})

test('district streams bounded chunks, exposes surface and releases owned resources',()=>{
  const outer=new T.Scene(),districtExit=[]
  const district=createSantoriniDistrict(outer,{origin:{x:100,y:4,z:200},
    activeRadius:0,prefetchRadius:1,maxLoadsPerUpdate:2,showNpcMarkers:true,
    onExit:event=>{districtExit.push(event)}})
  assert.equal(outer.children[0],district.root)
  assert.equal(district.stats().chunks,48)
  assert.equal(district.stats().buildings,48)
  assert.equal(district.stats().npcs,8)
  assert.equal(santoriniHeight(0,0,district.config),district.heightAt(0,0))
  let status=district.update({x:100,y:4,z:200})
  assert.ok(status.loaded<=2)
  for(let i=0;i<20&&district.streamer.loaded.size<3;i++)status=district.update({x:100,y:4,z:200})
  assert.ok(district.streamer.loaded.size>=1)
  const active=[...district.streamer.loaded.values()].filter(entry=>entry.object.visible)
  assert.ok(active.length>=1)
  const surface=district.surfaceAt(100,200)
  assert.ok(surface&&surface.world&&Number.isFinite(surface.world.y))
  const spawn=district.spawnNpc('maria')
  assert.ok(spawn.world&&Number.isFinite(spawn.world.x))
  district.connectivity.transfer('mainland',{source:'test'})
  assert.equal(districtExit.length,1)
  status=district.update({x:100+220,y:4,z:200+150})
  assert.ok(status.unloaded>=0)
  district.dispose();district.dispose()
  assert.equal(outer.children.length,0)
})

test('connectivity hands portals to the host without importing the old map',()=>{
  const events=[]
  const link=createConnectivity({origin:{x:20,z:-30},onExit:event=>events.push(event)})
  assert.equal(link.portals.length,3)
  const world=link.toWorld({x:0,y:2,z:0})
  assert.deepEqual(world,{x:20,y:2,z:-30})
  const local=link.toLocal(world)
  assert.ok(Math.abs(local.x)<1e-10&&Math.abs(local.z)<1e-10)
  const payload=link.transfer('mainland',{playerId:'p1'})
  assert.equal(payload.target,'existing-map')
  assert.equal(events.length,1)
  assert.equal(link.routeTo('harbor')[0],'mainland')
  assert.equal(link.nearestPortal(link.entry.world).id,'mainland')
})
