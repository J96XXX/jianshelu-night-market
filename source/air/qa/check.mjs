const {state,air,press,release,camera,world,offshore}=window.sim
const desktop=process.argv.includes('--desktop'),fire=k=>{press(k);release(k)}
const frames=n=>{for(let i=0;i<n;i++)step(40)}
frames(3)
const home=state.player.clone(),cash=state.money
function launch(){
 if(desktop)fire('KeyI')
 else {touchPress('KeyM');get('flightTrip').click()}
 assert.ok(air.current,'launch')
 assert.equal(air.current.phase,'lift')
}
launch()
console.log('start',air.current.start,air.current.goal)
frames(92)
press('KeyD');press('Space');frames(10)
assert.ok(Math.abs(air.current.bank)>.03&&air.current.y>22)
clickListeners.blur()
assert.equal(air.current.phase,'cruise')
fire('KeyM')
const t0=air.current.time
frames(3)
assert.equal(air.current.time,t0)
get('airExit').click()
frames(5)
assert.equal(air.current,null)
assert.equal(camera.far,220)
assert.ok(home.distanceTo(state.player)<.1)
assert.equal(offshore.root.parent.name,'')
const legs=[]
for(let leg=0;leg<2;leg++){
 launch()
 if(!desktop)touchPress('KeyQ')
 else press('KeyW')
 let n=0,topSpeed=0,stages=new Set(),last
 while(air.current&&n++<1150){
   if(n===70&&desktop)press('ShiftLeft')
   if(n===90)fire('KeyV')
   if(n===123)fire('KeyV')
   if(n===150)fire('KeyV')
   if(n===155&&desktop)release('ShiftLeft')
   // Manual cruise now flies over the pad. Request the final approach.
   if(desktop&&!air.current.guide&&air.current.distance<130){
     release('KeyW')
     fire('KeyQ')
   }
   const f=air.current
   if(last)assert.ok(Math.hypot(last.x-f.x,last.z-f.z)<3.8,'no teleport')
   last={x:f.x,z:f.z}
   topSpeed=Math.max(topSpeed,f.speed)
   stages.add(f.phase)
   frames(1)
 }
 if(air.current)console.log('stalled',air.current,offshore.stats)
 assert.ok(n<1150)
 assert.deepEqual([...stages],['lift','cruise','approach'])
 assert.ok(topSpeed>(desktop?69:34))
 assert.equal(camera.far,220)
 frames(5)
 assert.equal(state.ride,null)
 assert.ok(!world.blocked(state.player.x,state.player.z))
 assert.ok(leg?state.player.z<110:state.player.z>=825)
 assert.ok(!state.fishing)
 assert.equal(state.money,cash)
 legs.push({n,topSpeed,x:state.player.x,y:state.player.y,z:state.player.z})
 console.log('landed',legs.at(-1))
 const old=state.player.clone()
 press('KeyW');frames(5);release('KeyW');frames(10)
 assert.ok(old.distanceTo(state.player)>.08)
}
assert.ok(!caught)
fs.writeFileSync('.mecha/data/flight-'+(desktop?'desktop':'touch')+'.json',JSON.stringify(legs))
process.exit(0)
