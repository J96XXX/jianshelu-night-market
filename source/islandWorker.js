import {buildTile,plant,packMesh} from './islandTiles.js'
let data,shapes
self.onmessage=({data:job})=>{
 if(job.data){
   data=job.data
   shapes=[0,1,2,3].map(k=>packMesh(plant(k)))
   return
 }
 const packet=buildTile(data,job)
 const transfer=[]
 if(shapes){packet.shapes=shapes;shapes=null}
 for(const g of [packet.surface,packet.light,...(packet.shapes||[])])if(g){
   for(const key of ['position','color','normal','index','finish'])if(g[key])transfer.push(g[key].buffer)
 }
 for(const batch of [packet.boxes,packet.bulbs])transfer.push(batch.matrix.buffer,batch.color.buffer)
 self.postMessage(packet,transfer)
}
