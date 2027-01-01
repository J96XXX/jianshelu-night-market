// Run from work/game after the stage 10 production build. This release has
// unchanged embedded data, so we can verify and reuse all ten existing pieces.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import {createHash} from 'node:crypto'
import {DEFAULT_RELAY} from './match.js'
const dir='.final-night/10',deploy='../../deploy'
const source=fs.readFileSync(dir+'/game.html','utf8')
const title='丰城建设路夜市-整晚终局版.html'
const read=(file,root=deploy)=>fs.readFileSync(path.join(root,file),'utf8')
const digest=s=>createHash('sha256').update(s).digest('hex')
const open='<script>',close='</script>',tag='<script src="loader.js"></script>'
const start=source.lastIndexOf(open),end=source.lastIndexOf(close)
assert.ok(start>0&&end>start)
const script=source.slice(start+open.length,end)
assert.ok(script.includes(DEFAULT_RELAY)&&!script.includes('window.sim='))
assert.equal(DEFAULT_RELAY,'wss://minigames-relay.prong-jackrabbit.workers.dev')
new vm.Script(script)
const names=['heroModel','heroAnimations','crowdModels','fishModels','portData','portTerrain','streetScans','asset','voices']
const data=new Map(),nodes=new Map()
let page=source.slice(0,start)+tag+source.slice(end+close.length)
for(const id of names){
 const key='id="'+id+'">'
 const pos=page.indexOf(key)
 assert.ok(pos>=0,id)
 const a=pos+key.length,b=page.indexOf(close,a)
 assert.ok(b>a)
 data.set(id,page.slice(a,b))
 page=page.slice(0,a)+page.slice(b)
 nodes.set(id,{textContent:''})
}
const sizes={}
for(const file of fs.readdirSync(deploy,{recursive:true})){
 const stat=fs.statSync(path.join(deploy,file))
 if(stat.isFile())sizes[file]=stat.size
}
sizes['game.js']=Buffer.byteLength(script)
sizes['index.html']=Buffer.byteLength(page)
const largest=Object.entries(sizes).sort((a,b)=>b[1]-a[1])[0]
assert.ok(largest[1]<25*1024*1024)
const parts=new Set(Object.keys(sizes).filter(p=>p.startsWith('assets/')))
assert.equal(parts.size,10)
assert.equal((page.match(/<script src=/g)||[]).length,1)
let loaded=0
const context={
 document:{getElementById:key=>nodes.get(key),createElement:()=>({}),
  body:{appendChild(o){assert.equal(o.src,'game.js');loaded++}}},
 fetch:async key=>{
   assert.ok(parts.delete(key),key)
   return {ok:true,text:async()=>read(key)}
 }
}
// Exercise the actual Pages loader, including its two-piece street archive.
await vm.runInNewContext(read('loader.js'),context)
assert.equal(loaded,1)
assert.equal(parts.size,0)
for(const [id,content] of data)assert.ok(nodes.get(id).textContent===content,'different data '+id)
function roundtrip(html,js){
 for(const [id,node] of nodes){
   const key='id="'+id+'">'
   html=html.replace(key,()=>key+node.textContent)
 }
 assert.ok(html.replace(tag,()=>open+js+close)===source,'split output differs from release')
}
roundtrip(page,script)
for(const file of ['tv','audio']){
 for(const name of fs.readdirSync('../../outputs/'+file)){
   if(!/\.(mp4|mp3)$/.test(name))continue
   const key=file+'/'+name
   assert.ok(fs.readFileSync(deploy+'/'+key).equals(fs.readFileSync('../../outputs/'+key)),key)
 }
}
if(process.argv.includes('--publish-local')){
 const file='../../outputs/'+title
 if(!fs.existsSync(file))fs.writeFileSync(file,source,{flag:'wx'})
 assert.ok(fs.readFileSync(file,'utf8')===source,'Existing release differs. Choose a new name.')
 for(const [name,content] of [['game.js',script],['index.html',page]]){
   const target=path.join(deploy,name)
   if(read(name)===content)continue
   const temp=target+'.'+process.pid+'.tmp'
   fs.writeFileSync(temp,content,{flag:'wx'})
   fs.renameSync(temp,target)
 }
 roundtrip(read('index.html'),read('game.js'))
}
const report={title,bytes:Buffer.byteLength(source),sha256:digest(source),largest,
 index:sizes['index.html'],game:sizes['game.js'],gameHash:digest(script),files:Object.keys(sizes).length,
 reassembled:true,relay:DEFAULT_RELAY,local:process.argv.includes('--publish-local')}
console.log(JSON.stringify(report,null,2))
