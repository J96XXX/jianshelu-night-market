import test from 'node:test'
import {streetWindows} from './frameBudget.js'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,statSync} from 'node:fs'
import {doors,stalls,meta,sites} from './catalogReport.mjs'
import {menuFor,catalogFor} from './goods.js'

const formal=new URL('../../outputs/丰城建设路夜市-恶搞之家第6阶段-店铺商品对齐版.html',import.meta.url)
const check=new URL('../../outputs/丰城建设路夜市-恶搞之家第6阶段-店铺商品对齐版-验收检查.html',import.meta.url)
const source=readFileSync(new URL('./main.js',import.meta.url),'utf8')
const citySource=readFileSync(new URL('./city.js',import.meta.url),'utf8')

test('stage 6 delivery is the requested standalone file with all screenshot hooks',()=>{
  assert.ok(existsSync(formal))
  assert.ok(existsSync(check))
  const html=readFileSync(formal,'utf8')
  assert.ok(html.length<40*1024*1024,'delivery grew past the 40 MiB budget')
  for(const hook of ['tvtest','hometest','catalogtest'])assert.ok(html.includes(hook),hook)
  for(const id of ['asset','heroModel','crowdModels','fishModels','portData'])assert.ok(html.includes(`id="${id}"`),id)
  assert.doesNotMatch(html,/<script\b[^>]*\bsrc\s*=/i)
  assert.doesNotMatch(html,/window\.sim=/)
})

test('required world systems and the frame budget remain wired into the release entry',()=>{
  for(const symbol of ['createPatrol','createWeather','createFishing','createHarbor','television','createEcology','createDialogue','socialLife','setCrowdSkinPool'])
    assert.ok(source.includes(symbol),symbol)
  assert.match(source,/Math\.min\(\.095,frameSeconds\|\|1\/60\)/)
  assert.ok(source.includes('city.prepareStreet()'))
  assert.ok(citySource.includes('performanceStats'))
  assert.ok(citySource.includes('batchCrowd(people)'))
  assert.match(citySource,/streetWindows\(city\.chunks,removed\)/)
  assert.match(citySource,/candidates=street\.update\(camera\.position,/)
  // Exercise the indexed street path, including the low-power tier.
  const range={count:Infinity}
  const chunk={bike:-1,large:15,medium:30,box:{min:{z:0},max:{z:1},distanceToPoint:p=>p.z},
    mesh:{geometry:{drawRange:range}}}
  const street=streetWindows([chunk],new Set())
  for(const [distance,low,count] of [[1,false,Infinity],[25,false,30],[26,true,15],[5,true,Infinity]]){
    street.update({z:distance},low)
    assert.ok(chunk.mesh.visible)
    assert.equal(range.count,count)
  }
})

test('published catalog counts and runtime lookup cover every street site',()=>{
  assert.deepEqual([doors.length,stalls.length,sites.length,meta.staff.filter(row=>row[3]==='cook').length],[61,75,194,58])
  for(const site of sites){
    const entry=catalogFor(site),items=menuFor(site)
    assert.ok(entry,site.name)
    assert.equal(items.length,site.building==null?5:4,site.name)
    assert.ok(items.every(item=>Number.isInteger(item.cost)&&item.cost>0&&item.cost<=48),site.name)
  }
})

test('formal and check bundles stay close in size and the check bundle is the only debug variant',()=>{
  const releaseSize=statSync(formal).size,checkSize=statSync(check).size
  assert.ok(releaseSize>36*1024*1024&&releaseSize<40*1024*1024)
  assert.ok(checkSize>=releaseSize&&checkSize-releaseSize<4096)
  assert.match(readFileSync(check,'utf8'),/window\.sim=/)
  assert.doesNotMatch(readFileSync(formal,'utf8'),/window\.sim=/)
})

