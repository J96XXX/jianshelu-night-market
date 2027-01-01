import {bridgeX,spawn,games,stores} from './island.js'
export function islandDemoKey(query){
 return query.has('islandtest')?(query.get('islandtest')||'street'):null
}
export function islandCamera(key){
 const street={x:1.4,z:1083.2,a:2.72,pitch:-.086}
 const points={
   port:{x:bridgeX,z:78,a:Math.PI},bridge:{x:bridgeX,z:384,a:Math.PI},arrival:spawn('arrival'),
   drive:{x:bridgeX,z:78,a:Math.PI},pier:games.find(q=>q.id==='fishing'),
   shop:stores.find(q=>q.building===15),town:spawn('town'),
   facade:{x:2.22,z:1077.28,a:-2.19,pitch:-.163},
   life:{x:-46,z:1095,a:2.25,pitch:.024},
   iguana:{x:-46.04,z:1093.46,a:1.,pitch:.602},
   birds:{x:250.02,z:1312.1,a:1.96,pitch:-.184},
   towel:{x:-51,z:1094.56,a:2.32,pitch:.313},
   shade:{x:-51.72,z:1104.72,a:2.11,pitch:.135},
   cycle:{x:6.67,z:1087.7,a:-1.14,pitch:.197},
   walk:{x:-45.63,z:1099.2,a:.87,pitch:.22},
   queue:{x:46.52,z:1080.75,a:-1.02,pitch:.109},
   van:{x:-47.7,z:1081.3,a:2.39,pitch:.051},
   show:{x:2.32,z:1087.83,a:2.16,pitch:.147},
   fishing:{x:247.24,z:1307.15,a:2.83,pitch:.04},
   beach:{x:-51,z:1106,a:-.304,pitch:.075},street,night:street,1:street
 }
 return Object.prototype.hasOwnProperty.call(points,key)?points[key]:points.town
}
