import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {ROD,BOW,CLUB,LIGHT,codeFor} from './equipment.js'
export function review({sim,frame,tap,get,touchPress,clickListeners,pick,touch,boxes}){
 const {state:s,hero,world,move,press,release,camera,fishing,action}=sim
 const {player:p}=s
 const baseline=process.argv.includes('--baseline25')
 const check=(ok,msg)=>{console.log(msg,ok?'OK':'FAIL');if(!baseline)assert.ok(ok,msg)}
 const frames=n=>{for(let i=0;i<n;i++)frame(50)}
 const finger=n=>({pointerId:n,pointerType:'touch',preventDefault(){}})
 const use=get('reelTouch')
 const X=166+boxes[9][0],Z=83+boxes[9][2]
 const at=(x,z,a,deck=false)=>{
   move(X+x,Z+z,a)
   if(deck){p.deck=true;p.y+=3.66}
   frame()
 }
 const third=hero.guns[ROD-1]
 const hands=camera.children.find(g=>g.children.length===hero.guns.length+1)
 const first=hands.children[ROD-1]
 let probes=0,bad=0,minHeight=Infinity
 const geometry=(holder,dir,log=false)=>{
   const v=new Vector3()
   let blocked=0
   for(let i=0;i<=40;i++){
     v.copy(dir).multiplyScalar(i/40)
     holder.localToWorld(v)
     probes++
     if(world.wall(v.x,v.z,.012,v.y)){bad++;blocked++}
   }
   if(log&&blocked)console.log('obstruction',holder===third?'third':'first',blocked)
   return [blocked,+(v.y-p.y).toFixed(2)]
 }
 const rodEnd=new Vector3(0,1.81*.34,-1.81*.94)
 function sampleRod(){
   const rod=hero.root.visible?third:first
   assert.ok(rod.visible&&(hero.root.visible||hands.visible),'missing rod')
   const result=geometry(rod,rodEnd)
   minHeight=Math.min(minHeight,result[1])
   return result
 }
 const sites=[[0,0,0],[-.51,3.48,Math.PI],[.9,-2.16,0,true],[4.32,-3.02,Math.PI/2,true],[1.21,3.77,Math.PI,true],[-2.04,1.82,0]]
 for(const [x,z,a,deck] of sites){
   at(x,z,a,deck)
   assert.ok(!world.wall(p.x,p.z,.22,p.y+1.42))
   tap('Digit1');frames(8);tap('Digit0')
   const samples=[]
   for(let i=0;i<9;i++){frame();samples.push(sampleRod())}
   frames(7);samples.push(sampleRod())
   press('Aim');frames(8);samples.push(sampleRod())
   s.pitch=1.24;frames(8);samples.push(sampleRod())
   release('Aim')
   s.view=1
   for(const pitch of [0,1.24,-.46]){
     s.pitch=pitch;frames(4);samples.push(sampleRod())
   }
   s.view=0
   console.log('rod',x,z,'blocked',samples.map(v=>v[0]).join(','),'heights',samples.slice(-3).map(v=>v[1]).join(','))
 }
 move(42,95,Math.PI);frames(8)
 tap('Digit1');frames(6);tap('Digit0')
 const heights=[]
 for(let i=0;i<24;i++){frame();heights.push(sampleRod()[1])}
 console.log('shore tip min Y',Math.min(...heights),'points',probes,'blocked',bad,'min Y',minHeight)
 check(bad===0&&minHeight>=.12,'carried rod stays clear')
 s.pitch=.045
 use.onpointerdown(finger(7));frame()
 clickListeners.mouseup({button:0})
 check(s.fishing?.phase==='charge','unrelated mouseup cannot launch a touch cast')
 use.onpointercancel(finger(7));if(s.fishing)tap('KeyF')
 press('Fire');frame();press('Tab');tap('Escape');release('Tab')
 check(s.fishing?.phase==='charge','cancelled preview preserves charge')
 release('Fire');if(s.fishing)tap('KeyF')
 tap('Digit8');use.onpointerdown(finger(8));frames(4)
 clickListeners.mouseup({button:0});frame()
 check(s.drawAt!=null&&!s.kick,'unrelated mouseup cannot shoot touch bow')
 use.onpointercancel(finger(8));frames(16)
 tap('Digit2');press('Fire');tap('KeyJ');frame()
 check(!s.kick&&s.dancing,'forced holster cannot leak into a punch')
 release('Fire');if(s.dancing)tap('KeyJ')
 frames(16)
 tap('Digit1');frames(4)
 const changes=[]
 for(let i=0;i<120;i++){
   frame(3)
   clickListeners.wheel({deltaY:1,deltaMode:0,timeStamp:1000+i})
   changes.push(s.gun)
 }
 check(changes.filter((v,i)=>v!==changes[i-1]).length===2,'120 events reduced to two switches')
 frames(4);tap('Digit0');frames(4)
 const old={yaw:s.yaw,pitch:s.pitch,view:s.view}
 press('Fire');frame();press('Tab');release('Fire');release('Tab');frame()
 check(!s.fishing&&!fishing.rig.root.visible&&!s.aim,'release under wheel is safe')
 press('Fire');frame();press('Tab');tap('Digit2');release('Tab');release('Fire');frame()
 assert.equal(s.gun,1);assert.deepEqual({yaw:s.yaw,pitch:s.pitch,view:s.view},old)
 frames(4);tap('Digit0');frames(4)
 const aimBtn=get('aimTouch')
 aimBtn.onpointerdown(finger(9));frame();clickListeners.mouseup({button:2});frame()
 check(s.aim,'touch aim owns its release')
 aimBtn.onlostpointercapture(finger(9));frame()
 assert.ok(!s.aim)
 press('Fire');frame()
 tap('Digit3')
 assert.equal(s.gun,ROD);assert.equal(s.fishing.phase,'charge')
 if(!baseline)assert.match(get('fishNotice').textContent,/未携带/)
 tap('KeyF');release('Fire');frame()
 assert.ok(!s.fishing)
 frames(4);tap('KeyB');pick('海钓竿');frame()
 assert.equal(s.gun,0)
 frames(4);tap('KeyB');pick('反曲弓');frame()
 assert.equal(s.gun,BOW)
 frames(4);tap('KeyB');pick('木短棍');frame()
 assert.equal(s.gun,CLUB)
 frames(4);tap('KeyB');pick('手电筒');frame()
 assert.equal(s.gun,LIGHT)
 assert.deepEqual(s.pack.bag.map(g=>g.kind),['gun','ammo'])
 const shots=s.ammo.slice()
 for(const id of [LIGHT,ROD]){
   frames(4);tap(codeFor(id));frame();press('Aim');frame()
   assert.equal(action.observe(),undefined)
   action.attack();tap('KeyR');frame()
   assert.ok(!s.kick&&!s.reload)
   release('Aim')
 }
 assert.deepEqual(s.ammo,shots)
 console.log('pack gear, wheel commit, rejected selection, no tool shot or surrender OK')
 // Walk parallel to the water. Walking into the surf correctly stops at its bank.
 move(42,93,Math.PI/2);tap('Digit1');frames(12)
 press('KeyW');frames(6)
 const before=playerSpeed(),x0=p.x
 function playerSpeed(){return Number(s.footSpeed.toFixed(3))}
 assert.ok(before>1)
 press('Tab');tap('Digit2');frames(2);release('Tab')
 frames(6)
 console.log('before/after wheel speed',before,playerSpeed(),'delta X',p.x-x0)
 check(s.footSpeed>1&&p.x-x0>.5,'held walk resumes after quick wheel')
 release('KeyW');frames(10)
 press('KeyW');press('Tab');release('KeyW');release('Tab');frames(10)
 assert.ok(s.footSpeed<.02,'keyup in wheel must stop movement')
 press('KeyW');press('Tab');clickListeners.blur();release('Tab');frames(8)
 assert.ok(s.footSpeed<.02&&get('wheel').hidden,'blur cancels wheel and motion')
 const gearProbes=[[BOW,[new Vector3(.026,.045,-.64),new Vector3(0,.69,.13),new Vector3(0,-.69,.13)]],[CLUB,[new Vector3(0,.52,-.26)]],[LIGHT,[new Vector3(0,0,-.19)]]]
 for(const [k,ends] of gearProbes){
   tap(codeFor(k));probes=bad=0
   for(const [x,z,a,deck] of sites){
     at(x,z,a,deck)
     for(const view of [0,1]){
       s.view=view
       for(const pitch of [0,1.24,-.46]){
         s.pitch=pitch;press('Aim');frames(5)
         const holder=(hero.root.visible?hero.guns:hands.children)[k-1]
         const prev=bad
         for(const end of ends)geometry(holder,end)
         if(bad>prev)console.log('gear overlap',k,x,z,view,pitch,bad-prev)
         release('Aim')
       }
     }
     s.view=0
   }
   console.log('gear',k,'points',probes,'blocked',bad)
   check(!bad,'held prop clear '+k)
 }
}
