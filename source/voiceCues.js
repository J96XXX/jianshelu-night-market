import {recordings} from './voiceLibrary.js'
import {menuFor,catalogFor} from './goods.js'

// Pick from compatible recordings before requesting a decoder. In particular,
// shop dialogue, a rainy approach and a handover use the same register.
export function cue(kind,p,ids,random=Math.random){
 const code=p?.cast?.code||'M'
 const options=ids.filter(id=>recordings[id]?.[0].includes(code))
 if(!options.length)return
 const id=options[Math.floor(random()*options.length)]
 return {kind,id:'voice-'+id,text:recordings[id][2]}
}
export function counterCues(site,known=false,closing=false){
 const items=menuFor(site),has=re=>items.some(g=>re.test(g.name))
 const type=catalogFor(site)?.form
 // Trading never applies a last-minute discount or a clearance price.
 if(closing)return ['closing-01']
 if(type==='tea'&&has(/奶茶|奶青/))return ['milktea-01','milktea-02']
 if(site.id==null){
   if(['coat','shoe','material'].includes(type))return ['grocery-01','grocery-02']
   if(known&&['bowl','wrap','skewer'].includes(type))return ['greeting-05','grocery-01']
   return ['grocery-01']
 }
 if(has(/^冰镇西瓜$/))return ['fruit-01']
 if(/水果|果切/.test(site.name)&&type==='cold'&&!/捞/.test(site.name))return ['fruit-02']
 if(has(/羊肉串/))return ['bbq-01','bbq-02']
 if(items.some(g=>g.cost===10&&g.kind==='skewer'&&g.name.endsWith('三串')))return ['hawking-01','bbq-02']
 if(['炒粉','炒面','炒年糕'].every(v=>items.some(g=>g.name.includes(v))))return ['stirfry-01','hawking-02']
 if(has(/火腿.*饼/))return ['stirfry-02']
 if(known&&['wrap','skewer','bowl'].includes(type))return ['greeting-02']
 return []
}
export function streetCue(p,hour,rain,known,random){
 const choose=(kind,...ids)=>cue(kind,p,ids,random)
 const site=p.stall||p.islandSite||p.site
 if(rain&&p.job==='cook')return choose('weather','rain-01','rain-02')
 if(p.job==='cook'||p.job==='shop'||p.islandSite){
   const closing=site.hours&&site.hours[1]-site.hours[0]<24&&(site.hours[1]-hour+24)%24<.5
   return cue('hawking',p,counterCues(site,known,closing),random)
 }
 if(p.job==='patrol')return choose('reminder','patrol-01','patrol-02','patrol-03','patrol-04')
 if(p.cast.code==='C')return choose('greeting','kid-01','kid-02')
 if(p.cast.code==='O')return choose('greeting','elder-01','elder-02')
 if(p.cast.role==='angler'||p.islandRole==='angler'&&p.cast.code==='M')return hour>=17?choose('greeting','fisher-02','fishing-03'):choose('greeting','fisher-01')
 if(p.job==='buy')return choose('greeting','customer-01','customer-02','greeting-04')
 if(rain)return choose('weather','rain-02')
 if(p.cast.age==='young')return choose('greeting','greeting-03','reaction-02')
 if(known)return choose('greeting','greeting-03','greeting-01')
 return hour>=17&&hour<21?choose('greeting','dialect-01','dialect-02'):choose('greeting','dialect-02')
}
