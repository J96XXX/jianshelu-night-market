const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const {gzipSync,createGunzip}=require('node:zlib')
const esbuild=require('esbuild')
const read=file=>fs.readFileSync(file,'utf8')
const sha256=data=>createHash('sha256').update(data).digest('hex')
const pack=file=>gzipSync(fs.readFileSync(file),{level:9}).toString('base64')

// Older commands still select their original asset sets and filenames.
// Only targets with a distinct check file may put a check build beside it.
function target(args){
 const has=flag=>args.includes('--'+flag)
 const stage=args.find(a=>a.startsWith('--final-night='))?.slice('--final-night='.length)
 if(stage!==undefined&&!/^(8|9|10)$/.test(stage))throw Error('Expected --final-night=8, 9 or 10')
 const samples='../outputs/丰城建设路夜市-',deliveries='../../outputs/丰城建设路夜市-'
 const profiles=[
  ['full',{
   mecha:'.mecha/game',
   ...(stage?{['final-night='+stage]:'.final-night/'+stage+'/game'}:{}),
   overnight12:'.stage12/overnight12',overnight12b:'.stage12b/overnight12',
   overnight11:'.stage11/overnight11',overnight10:'.stage10/overnight10',
   overnight9:'.stage9/overnight9',overnight8:'.stage8/overnight8',
   ...Object.fromEntries([7,6,5,4,3,1].map(i=>['overnight'+i,'../overnight'+i])),
   bend:'../bend','home-final':'../home-final','stage9-detail':'../stage9-detail',
   matches:'../matches','stage8-detail':'../stage8-detail'
  }],
  ['bakeVoice',{'stage7-voice':'../stage7-voice'}],
  ['island',{'island-real':'../island-real','stage6-shops':deliveries+'恶搞之家第6阶段-店铺商品对齐版',island:'../island'}],
  ['release',{'stage5-home':'../stage5-home'}]
 ]
 for(const [profile,paths] of profiles){
  const key=Object.keys(paths).find(has)
  if(key)return {profile,base:paths[key],checkSuffix:key==='stage6-shops'?'-验收检查':'-check'}
 }
 const releases={
  'stage4-wildlife':'../stage4-wildlife','stage3-weapons':deliveries+'恶搞之家第3阶段-弓箭冷兵器版',
  'stage2-feel':deliveries+'整晚第2阶段-手感镜头版',controls:'../controls25',
  home2:'../home2',home1:'../home1',surrender:deliveries+'音效电视求饶版',
  'tv-fix':deliveries+'音效电视修复版',tv3:'../tv3',tv2:'../tv2',tv1:'../tv1',
  ...Object.fromEntries(Array.from({length:12},(_,i)=>['ultimate'+(i+1),'../ultimate'+(i+1)])),
  release:deliveries+'小游戏版',games:deliveries+'小游戏版'
 }
 const key=Object.keys(releases).find(has)
 if(key)return {profile:'release',base:releases[key],checkSuffix:key==='stage2-feel'?'-验收检查':undefined}
 return has('all-realistic')?{profile:'realistic',base:samples+'全员写实版'}:{profile:'sample',base:samples+'写实主角样板'}
}

async function cityAsset(release){
 const file='../city2.gz'
 if(!release)return fs.readFileSync(file)
 const size=fs.statSync(file).size
 const result=spawnSync('python3',['compact_city.py'],{maxBuffer:size})
 if(result.status!==0||result.stdout.length>=size){
  console.warn('Using original city archive')
  return fs.readFileSync(file)
 }
 // Verify the game's decoder against the original stream without retaining
 // two 58 MB uncompressed archives or copying the typed array into a Buffer.
 const hash=createHash('sha256')
 for await(const chunk of fs.createReadStream(file).pipe(createGunzip()))hash.update(chunk)
 const {gunzipSync}=require('three/addons/libs/fflate.module.js')
 if(sha256(gunzipSync(result.stdout))!==hash.digest('hex'))throw Error('City round-trip failed')
 return result.stdout
}

function portTerrain(){
 const {terrain,boxes,cylinders,spawn}=JSON.parse(read('../resources/port/collision.json'))
 const samples=Array(57*57)
 for(let i=0;i<terrain.length;i+=3){
  const x=Math.round((terrain[i]+70)/2.5),z=Math.round((terrain[i+2]+70)/2.5)
  samples[x+57*z]=Math.round(terrain[i+1]*1000)
 }
 if(samples.includes(undefined))throw Error('Unexpected port terrain grid')
 return JSON.stringify({boxes,cylinders,samples,spawn},(_,v)=>typeof v==='number'?Math.round(v*10000)/10000:v)
}

function shell(){
 const parts={FLIGHT_HTML:'air/hud.html',FLIGHT_CSS:'air/hud.css',MATCH_HTML:'match.html',
  ARCADE_CSS:'arcade.css',PACK_CSS:'pack.css',MATCH_CSS:'match.css',TV_CSS:'tv.css'}
 let html=read('index.html')
 for(const [tag,file] of Object.entries(parts)){
  const text=read(file)
  html=html.replace(tag,()=>tag.endsWith('_CSS')&&tag!=='FLIGHT_CSS'?text.replace(/\s*([{}:;,])\s*/g,'$1'):text)
 }
 return html
}

function bundle(check,allRealistic){
 const code=esbuild.buildSync({define:{CHECK_GAME:String(check),ALL_REALISTIC:String(allRealistic)},
  entryPoints:['main.js'],bundle:true,write:false,minify:true,legalComments:'inline',target:'es2020'}).outputFiles[0].text
 const license=read(path.join(require.resolve('three'),'../../LICENSE'))
 return '/*! '+license+' */\n'+code.replace(/<\/script/gi,'<\\/script')
}

// Stream large fields into a sibling temporary file. A failed build leaves
// the last good release in place and never publishes a partial document.
function writePage(output,html,fields,limit){
 fs.mkdirSync(path.dirname(output),{recursive:true})
 const tmp=output+'.'+process.pid+'.tmp'
 const fd=fs.openSync(tmp,'wx')
 try{
  try{
   const tokens=new RegExp('('+Object.keys(fields).join('|')+')','g')
   const written=new Set()
   for(const part of html.split(tokens)){
    if(Object.hasOwn(fields,part)){
     if(written.has(part))throw Error('Duplicate field '+part)
     written.add(part)
     fs.writeFileSync(fd,fields[part])
    }else fs.writeFileSync(fd,part)
   }
   if(written.size!==Object.keys(fields).length)throw Error('Incomplete HTML template')
  }finally{fs.closeSync(fd)}
  const size=fs.statSync(tmp).size
  if(size>limit)throw Error(output+' exceeds '+limit+' bytes: '+size)
  fs.renameSync(tmp,output)
  console.log(output,size,'bytes')
 }finally{fs.rmSync(tmp,{force:true})}
}

async function build(args){
 const {profile,base,checkSuffix}=target(args)
 const allRealistic=profile!=='sample',full=profile==='full'||profile==='bakeVoice'
 const mecha=args.includes('--mecha'),both=args.includes('--both')
 const baseline=args.includes('--before')
 if(baseline&&!(base.startsWith('.stage12')&&args.includes('--check')))throw Error('Use --before with --overnight12 or --overnight12b and --check')
 if(both&&(!mecha||args.includes('--check')))throw Error('Use --both with --mecha alone')
 if(profile==='bakeVoice'&&spawnSync('python3',['bake_voice.py'],{stdio:'inherit'}).status!==0)throw Error('声线烘焙校验失败')
 const voices=fs.readFileSync(full?'../cast-voices.json':'../voices.json')
 // SHA-256 of the accepted stage 7 voices tag. Avoid loading a 40 MB HTML
 // archive just to check the same immutable audio payload.
 if(profile==='full'&&sha256(voices)!=='027874589fb7f2cb4708007b2e88fe5ede55fbd2cb74f4029a6c36c2cde245f6')throw Error('Stage 7 voice bank changed')
 const city=await cityAsset(allRealistic&&profile!=='realistic')
 if(full||profile==='island')require('./bake_island.cjs')
 const ids=['Female_Adult_02','Male_Adult_07','Business_Female_01','Construction_Male_02','Chef_Female_01','Delivery_Male_01','Female_Adult_16']
 if(full)ids.push('Police_Male_05','Female_Child_02')
 const html=shell()
 const fields={
  HERO_MODEL:mecha?require('./assets/people/tools/archive.cjs').compact(
   fs.readFileSync('assets/people/models/survival_character.low.glb.gz')):pack('../resources/rocketbox/Male_Adult_10.low.glb'),
  HERO_ANIMATIONS:fs.readFileSync('rocketbox-anims.json.gz').toString('base64'),
  CROWD_MODELS:mecha?require('./assets/people/tools/archive.cjs').peopleArchive(ids):JSON.stringify(allRealistic?ids.map(id=>({id,data:pack('../resources/rocketbox/low/'+id+'.low.glb')})):[]),
  FISH_MODELS:JSON.stringify([1,2,3].map(i=>pack('../resources/fish/fish'+i+'.glb'))),
  HARBOR_BINARY:pack('../resources/port/harbor.glb'),HARBOR_COLLISION:portTerrain(),
  STREET_SCANS:fs.readFileSync('streetScans.jpg').toString('base64'),
  CITY_DATA:city.toString('base64'),SYSTEM_VOICES:voices
 }
 for(const check of both?[false,true]:[args.includes('--check')]){
  const checkPath=checkSuffix?base+checkSuffix:'../hero-v2-check'
  const output=(baseline?path.join(path.dirname(base),'before-check'):check?checkPath:base)+'.html'
  writePage(output,html,{...fields,GAME_BUNDLE:bundle(check,allRealistic)},mecha&&!check?42_000_000:Infinity)
 }
}

if(require.main===module){
 process.env.GOMAXPROCS??='1'
 process.env.GOMEMLIMIT??='48MiB'
 build(process.argv.slice(2)).catch(err=>{console.error(err);process.exitCode=1})
}
module.exports={target,shell,bundle,writePage}
