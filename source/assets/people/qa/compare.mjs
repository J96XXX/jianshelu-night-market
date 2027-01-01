import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {expand} from '../archive.js'

// Preserve historical byte-for-byte comparisons of the nine original models.
// The new guest is verified separately before comparing the original entries.
export function comparisonModels(text){
 const models=JSON.parse(text)
 if(!models[0]?.data.startsWith('.'))return models
 const compressed=Buffer.from(expand(models[0].guest))
 const original=readFileSync(new URL('../models/army_girl.low.glb',import.meta.url))
 assert.deepEqual(gunzipSync(compressed),original)
 delete models[0].guest
 for(const model of models)model.data=Buffer.from(expand(model.data)).toString('base64')
 return models
}

// Keep strict source checks for both the mecha slot and historical samples.
export function verifyHero(text,legacy){
 if(!text.startsWith('.')){
  if(legacy!=null)assert.ok(text===legacy,'Legacy hero changed')
  else assert.deepEqual(gunzipSync(Buffer.from(text,'base64')),readFileSync('../resources/rocketbox/Male_Adult_10.low.glb'))
  return
 }
 const stream=Buffer.from(expand(text))
 assert.deepEqual(stream,readFileSync(new URL('../models/survival_character.low.glb.gz',import.meta.url)))
 assert.deepEqual(gunzipSync(stream),readFileSync(new URL('../models/survival_character.low.glb',import.meta.url)))
}
