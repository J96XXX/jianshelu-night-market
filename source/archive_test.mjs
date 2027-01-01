import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {unpackDeltas} from './bytes.js'
import light from './evening.js'
import maps from './passageData.js'

// Digests of the unpacked, approved assets before delta encoding.
for(const [name,data,stride,length,sha] of [
 ['evening',light,4,131072,'b86289f400591b33e912d1dac74c5d0562b8d7186674d0ecac9e5c98effc113e'],
 ['street',maps.street.data,maps.street.cols,10027008,'df89fba7fe9d2f61f7191884304b315cefbaee171e069cda4de7fddf3e973dbe'],
 ['port',maps.port.data,maps.port.cols,4408320,'9c404aed355d6bb671c08bc7c63d4ed6560ad91515cbe1454e43fccf1e522776']
])test(name+' decodes without changing any sample or collision flag',()=>{
 const bytes=unpackDeltas(data,stride)
 assert.equal(bytes.length,length)
 assert.equal(createHash('sha256').update(bytes).digest('hex'),sha)
})

import build from './build.cjs'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('archive profiles retain their distinct resources and output directories',()=>{
 for(const [flag,profile,base] of [
  ['--mecha','full','.mecha/game'],['--final-night=9','full','.final-night/9/game'],
  ['--overnight12b','full','.stage12b/overnight12'],['--overnight11','full','.stage11/overnight11'],
  ['--stage7-voice','bakeVoice','../stage7-voice'],['--island-real','island','../island-real'],
  ['--ultimate12','release','../ultimate12'],['--controls','release','../controls25']
 ]){
  const chosen=build.target([flag])
  assert.equal(chosen.profile,profile)
  assert.equal(chosen.base,base)
 }
 assert.throws(()=>build.target(['--final-night=12']))
 assert.ok(build.target(['--stage2-feel','--check']).checkSuffix)
})

test('over-budget bytes or incomplete templates leave the last good release intact',t=>{
 const dir=mkdtempSync(join(tmpdir(),'night-market-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const path=join(dir,'game.html')
 const write=(html,value)=>build.writePage(path,html,{GAME:value},3)
 write('GAME','海')
 assert.throws(()=>write('GAME','海a'),/exceeds/)
 assert.throws(()=>write('missing','x'),/Incomplete/)
 assert.throws(()=>write('GAME GAME','x'),/Duplicate/)
 assert.deepEqual(readdirSync(dir),['game.html'])
 assert.equal(readFileSync(path,'utf8'),'海')
})
