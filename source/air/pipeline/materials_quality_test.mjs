import test from 'node:test'
import assert from 'node:assert/strict'
import {armorWGSL} from './materials.js'

test('armor lighting follows the live sun, detail tier and rain uniforms',()=>{
  assert.match(armorWGSL,/let keyDir=normalize\(scene\.sunNight\.xyz\)/)
  assert.doesNotMatch(armorWGSL,/normalize\(vec3f\(-\.67,\.72,-\.34\)\)/)
  assert.match(armorWGSL,/let keyColor=mix\(vec3f\(1\.,\.71,\.46\),vec3f\(\.36,\.58,1\.\),night\)/)
  assert.match(armorWGSL,/let detail=scene\.weather\.y/)
  assert.match(armorWGSL,/let panelLine=1\.-smoothstep/)
  assert.match(armorWGSL,/let wet=scene\.weather\.x/)
  assert.match(armorWGSL,/let wetSpec=pow/)
  assert.match(armorWGSL,/return packLight\(c\)\*\.75/)
})

test('armor shader keeps the existing frame bindings and entry points',()=>{
  assert.match(armorWGSL,/@group\(0\) @binding\(0\) var<uniform> scene: Frame/)
  assert.match(armorWGSL,/@vertex fn vertex/)
  assert.match(armorWGSL,/@fragment fn fragment/)
  assert.equal((armorWGSL.match(/@fragment fn fragment/g)??[]).length,1)
})
