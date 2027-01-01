import {stovePulse,footTraffic} from './marketRhythm.js'
import {weapons} from './equipment.js'
import {geography,localActors,climateMix,transition,smooth,unit,bgmFor,distance,stallKind,stallBlocked} from './audioScene.js'
import {sheds,hillside} from './portGround.js'

const locate=geography(sheds,hillside)
const available=p=>p&&!p.offDuty&&!p.reaction&&!p.down&&!p.stun&&!p.fear&&!p.anger&&!p.focus&&!p.social
const indoor=id=>id==='warehouse'||id==='home'
const plaza=[196,246.94,293.66,392,220,261.63,329.63,392,164.81,196,246.94,329.63]

export function soundscape(m,step,hit){
 const {loop,bank,source}=m
 const bikes=new WeakMap(),footfall=new WeakMap(),keys=new WeakMap()
 let headCount,heatClock=0,serial=0,area,local,sky,state,camera,world,covered,listener
 let lastSleep=0,scan=0,census=0,t=0,elapsed=0,weatherAge=0,thunderAt=12,previousHour
 let guitarAt=0,guitarStep=0,sirenAt=0,phase=0,natureAt=0,gullAt=20,clickAt=0,callAt=0,chopAt=0
 let nextMarket=0,alternate=false,previousBed,fade=transition(),rainFade=transition(),seconds=2
 const beds=new Map()
 function key(obj){
   if(!keys.has(obj))keys.set(obj,++serial)
   return keys.get(obj)
 }
 function refresh(dt){
   elapsed+=dt
   scan-=dt;census-=dt
   const crossed=listener?distance(state.player,listener):Infinity
   const moved=crossed>2||listener.covered!==covered
   if(scan>0&&!moved)return
   const p=state.player,check=census<=.001||moved
   listener={x:p.x,z:p.z,covered}
   area=locate(p,covered,area?.bay)
   const next=localActors(world,p,state.ride,bikes,elapsed,check,local?.hot)
   // A travel/reset can skip a neighbourhood in one frame. Keep the
   // existing bed crossfade but discard its census and old footstep phases.
   if(crossed>12){
     headCount=next.people
     for(const {q} of next.walkers)footfall.delete(q)
   }
   if(!check){next.walkers=local.walkers;next.people=local.people}
   else census=.2
   local=next
   scan=.099;elapsed=0
   if(local.people){bank.prime('passerby','bump');if(m.voices)bank.prime('onlookers')}
   if(state.fishing)bank.loop('reel')
   if(local.open){bank.prime('cleaver');if(m.voices&&!state.dialogue?.cast)bank.prime('vendor')}
   if(state.fishing)bank.prime('cast','float_in','bite','land_fish')
   if(weapons[state.gun]?.capacity)bank.prime('shot','whistle')
   if(state.ride)bank.prime('barrier')
   if(state.ride?.skate)bank.prime('deck')
 }
 function ambience(dt){
   const {zone,street,shore,grove,hill,room}=area
   const {time,crowd,crowdHz,hour,wind,horizon,insects}=sky
   const swell=.56+.27*Math.sin(1.12*t)+.17*Math.sin(1.73*t)
   let id=zone,o={detail:.24,bus:'outside',rank:1,family:'bed',rise:.16,fade:.028}
   if(zone==='market'){
     if(time==='peak'&&crowd&&t>=nextMarket){
       if(nextMarket)alternate=!alternate
       nextMarket=t+44+22*Math.floor(Math.random()*2)
     }
     id='market_'+time
     const late=time==='late'
     const bustle=.74+.26*footTraffic(hour)+.045*Math.sin(.18*heatClock+.17*listener.z)
     const scale=street*(late?(hour>=2&&hour<6?.15:.27):crowd*bustle)
     Object.assign(o,{texture:late?'wind':'crowd',sample:id,level:.24*scale,sampleLevel:.42*scale,
       hz:Math.min(crowdHz,horizon),rise:.8})
     if(time==='peak'&&alternate)o.variant=2
   }else if(zone==='coast'){
     Object.assign(o,{texture:'surf',sample:'coast_wash',level:shore*(.064+.118*swell),
       hz:430+950*swell+650*wind,sampleHz:horizon,sampleLevel:shore*(.24+.09*swell)})
   }else if(zone==='hill'||zone==='grove'){
     const forest=zone==='grove',dark=hour>=19||hour<6
     const depth=forest?grove:hill
     id+=dark?'_night':'_day'
     Object.assign(o,{texture:'wind',sample:dark?'hill_crickets':forest?'beach_grove':'wind_eaves',
       level:depth*(.032+.11*wind)*(dark?.56:1),hz:forest?2250:820,sampleHz:horizon,
       sampleLevel:depth*(dark?.22*insects:.16+.22*wind)})
   }else if(room){
     Object.assign(o,{texture:room==='home'?'room':'hollow',bus:'room',sample:room,level:room==='home'?.085:.116,
       hz:room==='home'?390:960,sampleHz:hour>=6&&hour<9?6400:4300,sampleLevel:.26})
   }
   if(id!==previousBed){
     const sameZone=previousBed&&id.split('_')[0]===previousBed.split('_')[0]
     seconds=indoor(id)||indoor(previousBed) ? .6 : sameZone ? 6 : 2
     previousBed=id
   }
   beds.set(id,o)
   const layers=fade(id,dt,seconds)
   for(const [name,w] of layers){
     const bed=beds.get(name)
     if(!bed?.level)continue
     loop(name,{...bed,level:w*bed.level,sampleLevel:w*bed.sampleLevel})
   }
   for(const name of beds.keys())if(!layers.some(([k])=>k===name))beds.delete(name)
   // Through the warehouse walls, only the actual nearby water survives.
   if(room&&shore>.02&&layers.length===1)
     loop('window',{texture:'surf',bus:'outside',level:.084*shore,hz:880})
   if(area.pier&&!room){
     const p=area.pier,k=hour>=6&&hour<9?1:hour>=19||hour<6?.707:.85
     loop('mooring',{family:'pier',sample:'pier_mooring',bus:'outside',position:p,texture:'hollow',y:1,
       level:.14*k*(.6+.35*Math.sin(t*2.1)),sampleLevel:.31*k,hz:620,sampleHz:horizon,rise:.8,fade:1.2})
   }
   const tree=area.tree||area.court
   if(tree&&!room){
     loop('leaves',{family:'wind',position:tree,y:(state.player.y||0)+3,bus:'outside',texture:grove?'surf':'wind',
       level:(.055+.105*wind)*(.83+.16*Math.sin(t*.84))*(grove||hill),hz:grove?2750:950})
   }
   if((hill||grove)&&t>=natureAt){
     const bird=hour>=6&&hour<18,strength=(bird?sky.birds:insects)*Math.max(hill,grove)
     natureAt=t+(bird?4:1.6)+Math.random()*(bird?7:3)
     if(strength>.09){
       const hz=(bird?1750:3950)+480*Math.random()
       for(const delay of [0,.115])source({bus:'outside',rank:0,family:'nature',type:'sine',position:tree,
         y:(state.player.y||0)+3,level:strength*(bird?.038:.022),freq:hz,end:hz*(bird?1.52:1.035),seconds:.106,delay})
     }
   }
   if(area.port&&shore>.5&&hour>=6&&hour<16)bank.prime('gull')
   if(t>=gullAt&&area.port&&shore>.5&&!covered&&hour>=6&&hour<16&&sky.rain<.8&&sky.horizon>2600){
     gullAt=t+22+33*Math.random()
     hit('gull',{bus:'outside',rank:0,level:.11})
   }
 }
 function weather(dt){
   const {rain,rainHz,hour,wet}=sky
   const roof=covered||!!state.inside||area.room
   if(!roof&&area.zone==='market'&&sky.wind>.34){
     loop('streetWind',{bus:'outside',texture:'wind',hz:520+sky.wind*700,level:(sky.wind-.34)*area.street*.055})
   }
   if(wet>0)bank.prime('wet_step')
   for(const [name,w] of rainFade(roof?'roof':'rain',dt,.25)){
     const top=name==='roof',weight=w*rain
     if(!weight)continue
     loop(name,{detail:.18,texture:name,sample:top?'roof_rain':'road_rain',rank:1,bus:'rain',rise:.1,fade:.12,
       level:weight*(top?.11:.115),sampleLevel:weight*(top?.32:.39),
       hz:top&&(area.room||state.inside)?Math.min(2800,rainHz):rainHz})
   }
   const jump=previousHour!=null&&Math.abs(hour-previousHour)>1&&Math.abs(hour-previousHour)<23
   previousHour=hour
   if(state.climate?.mode!=='rain'||state.climate.sky.rain<=.85||state.sleep||jump){
     weatherAge=0;thunderAt=12
     return
   }
   if(!weatherAge)bank.prime('thunder')
   weatherAge+=dt
   if(weatherAge>=thunderAt){
     thunderAt=weatherAge+45+45*Math.random()
     if(roof)return
     const range=Math.random(),hz=3200-2300*range,level=.66*10**((-3-9*range)/20)
     const info={family:'thunder',rank:0,bus:'outside',hz,level,attack:.08,pan:Math.random()*.64-.32}
     if(!hit('thunder',info))source({...info,texture:'thunder',freq:hz,end:85,seconds:2.5})
   }
 }
 function street(){
   for(const {s,kind,blocked,blend} of local.hot){
     if(s.closed||world.vendors?.get(s)?.offDuty)continue
     const coal=kind==='grill',pot=kind==='broth'
     const up=stovePulse(heatClock,s.z)
     const k=blend*(1-sky.rain*(coal?.61:.32))*(.72+.54*up)
     const hz=pot?580:coal?1280:3100
     loop('stall'+key(s),{family:'heat',texture:pot?'broth':coal?'coal':'oil',sample:pot?null:kind,bus:'stalls',
       position:s,y:pot?1.36:1.14,blocked,filter:'bandpass',q:pot?.68:1.2,hz:hz*(1+.26*up),sampleHz:5900+2100*up,
       rate:.975+.011*(key(s)%5)+.025*up,level:(pot?.145:.18)*k,sampleLevel:.36*k,rise:.18,fade:.36})
   }
   for(const {b,speed} of local.riders){
     if(b===state.ride)continue
     const u=unit(speed/6)
     loop('bike'+key(b),{family:'courier',sample:'courier',position:b,bus:'outside',texture:'wheel',y:.45,
       hz:750+2900*u,level:(.08+.15*u)*(sky.time==='late'?.7:1),rate:.8+.38*u,rise:.18,fade:.35})
   }
   for(const {q,blocked} of local.walkers){
     const current=Math.floor(q.phase/Math.PI),last=footfall.get(q)
     if(last!==undefined&&current!==last&&current-last===1&&!q.sit&&q.mode!=='idle'&&!q.offDuty&&!q.down&&!q.riding)
       step(q,sky.wet,true,blocked)
     footfall.set(q,current)
   }
   if(calling){
     const {s,v}=calling
     if(v.released||v.fading)calling=null
     else if(s.closed||distance(s,state.player)>=18||!available(world.vendors?.get(s))){
       v.retire()
       calling=null
     }
   }
 }
 let calling
 function serve(s,p,browse){
   if(!state||!s||s.closed||!available(p)||!world||m.talking)return
   const d=distance(state.player,s)
   if(stallKind(s.name)==='cleaver'&&d<8&&t>=chopAt){
     if(calling)return
     chopAt=t+6;callAt=Math.max(callAt,t+1)
     const o={bus:'stalls',blocked:stallBlocked(world,state.player,s),family:'cleaver',rank:0,level:.29,position:s}
     if(!hit('cleaver',o)){
       source({...o,type:'triangle',freq:380,end:91,seconds:.11})
       source({...o,level:.21,freq:2500,end:470,seconds:.083})
     }
   }else if(browse&&m.voices&&d<18&&t>=callAt&&!p.talking){
     if(state.dialogue&&!state.dialogue.canCall(p)||Math.random()>=.2)return
     callAt=t+12
     if(p.cast)return state.dialogue?.call(p)
     const v=hit('vendor',{bus:'stalls',blocked:stallBlocked(world,state.player,s),family:'shout',rank:0,position:s,level:.39,hz:7600-5300*smooth(d,6,16)})
     if(v){calling={s,v};state.dialogue?.called(p)}
   }
 }
 function specials(){
   const v=state.ride
   if(v?.siren&&v.special&&t>=sirenAt){
     sirenAt=t+.36;phase=1-phase
     const hz=(v.special==='police'?(phase?880:660):(phase?680:520))*(1+Math.min(.08,Math.abs(v.speed||0)*.006))
     source({family:'siren',bus:'motor',position:v,y:1.5,type:'sawtooth',rank:1,level:.06,freq:hz,hz:1700,seconds:.36})
   }
   if(state.night&&Math.abs(state.player.z+173.5)<30&&t>=guitarAt){
     const zhou=state.hosts?.find(p=>p.storyId==='zhou')
     if(available(zhou)){
       guitarAt=t+.42
       source({position:zhou,rank:0,bus:'guitar',family:'guitar',type:'triangle',freq:plaza[guitarStep++%plaza.length],
         level:.075,hz:1900,seconds:.52})
     }
   }
 }
 function drive(v){
   if(!v)return
   const speed=Math.abs(v.speed||0),u=unit(speed/(v.maxSpeed||(v.skate?8.5:v.car?15:10.8)))
   if(v.skate&&v.lift>0)return
   const k=v.skate?'skate_roll':v.car?'car':'scooter'
   const kind=v.model?.profile?.kind
   const pitch=kind==='sports'||kind==='roadster'?1.16:kind==='trail'||kind==='delivery'?.9:1
   if(!v.skate)loop('motor',{family:'motor',type:v.car?'sawtooth':'triangle',bus:'motor',rank:1,
     freq:v.car?pitch*(46+112*u+32*Math.sin(u*9)**2):75+202*u,hz:v.car?285+680*u:1300,level:.014+.035*u,fade:.14})
   if(speed>.3)loop(k,{family:'wheel',bus:'motor',rank:1,sample:k,texture:'wheel',rate:.8+.38*u,
     level:(.045+.126*u)*(v.skate?1.25:1),sampleLevel:.15+.22*u,hz:1200+4800*u,fade:.12})
 }
 function reel(f){
   if(f?.phase!=='reel')return
   const u=unit(f.tension),danger=smooth(f.strain||0,.8,1.55),rate=.85+.3*u
   loop('line',{family:'line',rank:2,bus:'fx',filter:'bandpass',q:6,hz:550+1550*u,level:.012+.058*u+.062*danger,fade:.045})
   if(!f.holding){m.stop('ratchet');return}
   if(bank.loop('reel'))loop('ratchet',{family:'ratchet',sample:'reel',rate,rank:2,hz:3800+3600*danger,level:.25,fade:.04})
   else if(t>=clickAt){
     clickAt=t+1/(9*rate)
     source({family:'ratchet',freq:1250*rate,end:800,seconds:.037,level:.064+.026*u})
   }
 }
 function update(cam,s,w,dt,rain,under){
   state=s;world=w;camera=cam;covered=under;t+=dt
   refresh(dt)
   // Let AudioParam smoothing interpolate, even at 120 Hz render cadence.
   heatClock=Math.floor((s.time??0)*12)/12
   headCount??=local.people
   if(headCount!==local.people)headCount=Math.abs(local.people-headCount)<.015?local.people:headCount+(local.people-headCount)*(1-Math.exp(-dt*2.6))
   sky=climateMix(s.climate?.sky||{rain},headCount,local.open)
   m.frame(camera,state,area)
   const age=s.sleep?.age||0
   if(age>0&&lastSleep===0)bank.prime('bedding')
   if(age>=.18&&lastSleep<.18)hit('bedding',{level:.2,bus:'room'})
   lastSleep=age
   reel(s.fishing);drive(s.ride)
   weather(dt);ambience(dt);street();specials()
   if(weatherAge>=1&&weatherAge<12)m.prepare('thunder')
   m.finish(dt,bgmFor(area,sky.hour,s.fishing))
 }
 function reset(){
   headCount=local=undefined
   elapsed=census=scan=0
   lastSleep=state?.sleep?.age||0;listener=undefined;area=undefined;previousBed=undefined;weatherAge=0;thunderAt=12
   fade=transition();rainFade=transition();beds.clear();calling=null
 }
 return {update,serve,reset,get area(){return area},get sky(){return sky}}
}
