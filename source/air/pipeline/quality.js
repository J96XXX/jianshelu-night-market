// City keeps ownership of the frame budget, render targets, MSAA and reflections.
// Legacy ids: 2 = economy, 0 = adaptive, 1 = fine.
export const profiles = Object.freeze([
  {id:'smooth',   label:'流畅', city:2, glow:.76, scatter:0,   clarity:0,    taps:0},
  {id:'balanced', label:'均衡', city:0, glow:.92, scatter:.035,clarity:.045,taps:4},
  {id:'fine',     label:'精细', city:1, glow:1,   scatter:.055,clarity:.07, taps:4},
  {id:'cinema',   label:'电影', city:1, glow:1.08,scatter:.075,clarity:.09, taps:8}
].map(Object.freeze))

export function compactDisplay(city, nav=globalThis.navigator){
  // compact also covers coarse pointers and machines with little RAM.
  const mobile = nav?.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent || '')
    || (nav?.platform==='MacIntel' && nav.maxTouchPoints>1)
  return !!(city.compact || mobile)
}

export function defaultQuality(city, nav){
  return profiles[compactDisplay(city,nav) ? 0 : 1]
}

export function qualityControl(city, nav){
  let profile
  function select(id){
    const next=profiles.find(p=>p.id===id)
    if(!next)throw new RangeError('未知画质档位')
    if(city.quality!==next.city)city.setQuality(next.city)
    profile=next
    return profile
  }
  select(defaultQuality(city,nav).id)
  return {
    get profile(){return profile},
    select,
    cycle(){return select(profiles[(profiles.indexOf(profile)+1)%profiles.length].id)}
  }
}

export function flightDetail(city){
  if(city.quality===2 || (city.compact && city.quality!==1))return 0
  return Number(city.uniforms.surfaceDetail.value>=.5)
}
