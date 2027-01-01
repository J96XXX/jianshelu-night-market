export function check({sim,frame,tap,get}){
 const {state:s,world,move}=sim
 const sample=(key,x,z,a)=>{
   move(x,z,a);frame(34)
   console.log(key,x,z,get('district').textContent,get('prompt').innerHTML,get('waypoint').textContent)
 }
 console.log('start',s.player.toArray(),s.money)
 sample('start',-.43,50,0)
 sample('bend',0,68,Math.PI)
 sample('port',125,76,1.57)
 tap('KeyM');get('islandRoute').click()
 for (const z of [76,96,700,816,825,855.45]) sample('out',176.5,z,Math.PI)
 sample('town',1.2,1051,Math.PI)
 tap('KeyM');get('toHome').click()
 for (const z of [825,816,774,96,89,82,76])sample('back',176.5,z,0)
 sample('foot',176.5,96,0);tap('KeyK');frame()
 console.log('skate',!!s.ride,get('prompt').innerHTML,get('guide').innerHTML)
 if(s.ride)tap('KeyK')
 sample('gun',48,76,1.57);tap('Digit2');frame(50);tap('Fire');frame(20)
 const ammo=s.ammo[1];for(let i=0;i<4;i++)frame(40)
 tap('Fire');frame(20);frame(80)
 console.log('tap 60ms before ready',ammo,'->',s.ammo[1])
}
