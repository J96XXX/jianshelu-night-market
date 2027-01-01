import {comparisonModels,verifyHero} from './assets/people/qa/compare.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createGunzip,gunzipSync} from 'node:zlib'
import {cityArchive} from './cityArchive.mjs'
import {buildSync} from 'esbuild'

// Run after node build.cjs --home1. ULTIMATE12_FILE selects another release.
const home1='../home1.html'
const surrender='../../outputs/丰城建设路夜市-音效电视求饶版.html'
const doc=readFileSync(process.env.ULTIMATE12_FILE||(existsSync(home1)?home1:existsSync(surrender)?surrender:existsSync('../tv3.html')?'../tv3.html':existsSync('../tv2.html')?'../tv2.html':'../ultimate12.html'),'utf8')
const payload=id=>doc.split('id="'+id+'">')[1]?.split('</script>')[0]

test('究极版内联脚本与当前全员写实发布构建一致，未开启检查接口',()=>{
 const actual=doc.slice(doc.lastIndexOf('<script>')+8,doc.lastIndexOf('</script>'))
 const js=buildSync({
  entryPoints:['main.js'],define:{CHECK_GAME:'false',ALL_REALISTIC:'true'},
  bundle:true,write:false,minify:true,legalComments:'inline',target:'es2020'
 }).outputFiles[0].text
 const expected=js.replace(/<\/script/gi,'<\\/script')
 assert.ok(actual.endsWith(expected),'stale or incorrect game bundle')
 assert.ok(!actual.includes('window.sim='))
 assert.ok(!/<script\b[^>]*\bsrc\s*=/i.test(doc))
})

test('究极版包含当前街区、码头、鱼和全部写实模板，压缩数据可无损还原',async()=>{
 const unpack=encoded=>gunzipSync(Buffer.from(encoded,'base64'))
 const {raw}=await cityArchive()
 const city=createGunzip()
 city.end(Buffer.from(payload('asset'),'base64'))
 let offset=0
 for await(const part of city){
  assert.ok(part.equals(raw.subarray(offset,offset+part.length)), 'city byte offset '+offset)
  offset+=part.length
 }
 assert.equal(offset,raw.length)
 const compare=(encoded,path)=>assert.ok(unpack(encoded).equals(readFileSync('../resources/'+path)),path)
 verifyHero(payload('heroModel'))
 compare(payload('portData'),'port/harbor.glb')
 const crowd=comparisonModels(payload('crowdModels'))
 const ids=['Female_Adult_02','Male_Adult_07','Business_Female_01','Construction_Male_02','Chef_Female_01','Delivery_Male_01','Female_Adult_16']
 if(payload('voices').includes('M/voice-patrol-01'))ids.push('Police_Male_05','Female_Child_02')
 assert.deepEqual(crowd.map(m=>m.id),ids)
 for(const {id,data} of crowd)compare(data,'rocketbox/low/'+id+'.low.glb')
 const fish=JSON.parse(payload('fishModels'))
 assert.equal(fish.length,3)
 fish.forEach((data,i)=>compare(data,'fish/fish'+(i+1)+'.glb'))
})
