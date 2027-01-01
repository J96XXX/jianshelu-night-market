// Facing +Z on leaving Jianshe Rd, left is +X. Keep the imported meshes,
// nav atlas and wave simulation in harbour-local metres.
export const streetGate=62, gateX=-41, gateZ=-7
export const offsetX=166, offsetZ=83, seam=offsetX-70, roadZ=offsetZ+gateZ
export const inPort=x=>x>=seam
export const onCoast=(x,z)=>x>=18||z>=64
export const approachX=offsetX+gateX
export const bendStart=66, radius=roadZ-bendStart
export const roadEnd=Math.PI*radius/2
// Distance from the start of the bend, and lateral offset to the right.
export function road(s,lane=0){
 if(s<0)return {x:-lane,z:bendStart+s,a:Math.PI}
 if(s>roadEnd)return {x:radius+s-roadEnd,z:roadZ+lane,a:Math.PI/2}
 const a=s/radius
 return {x:radius-(radius+lane)*Math.cos(a),z:bendStart+(radius+lane)*Math.sin(a),a:Math.PI-a}
}
export const signPosts=[38,78]
export const streetLights=[18,38,58,78,98,118]
export const parasols=[[15,87],[24,89],[40,85],[53,88],[70,86],[87,89]]
export const trail=x=>61+Math.sin(x*.126)*2.6
export const trees=[]
let seed=716
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
for(let x=20;x<seam-1;x+=3.65)for(let z=48;z<70;z+=3.5){
 const a=x+rand()*2,b=z+rand()*2
 if(Math.abs(b-trail(a))>2.1&&Math.abs(a-48)>1.6&&Math.abs(a-84)>1.6)
   trees.push([a,b,.72+rand()*.59,rand()])
}
export const clearRoad=(x,z)=>x<gateX&&Math.abs(z-gateZ)<5.4||x> -47&&z> -35&&z< -8
export function guide(player,hud){
 if(player.z>=173||player.z>=83&&Math.abs(player.x-176.5)<6){
   hud.navigate(['丰城港 · 桥头',roadZ,176.5])
   hud.toast(player.z>820?'沿金线回到桥头，光圈内可快速返港':player.z>=812?'靠近桥头光圈可快速返港':'沿桥向北直行下桥')
   return
 }
 const back=inPort(player.x)
 const msg=back?'沿码头向西穿过门架，沿海滨路右转回建设路':
   player.x>12?'沿海滨路向东直行，穿过门架即到丰城港':'从建设路街口出门左转，沿沙滩和树林之间的马路直行'
 hud.toast(msg)
 hud.navigate(back?['建设路街口',streetGate,0]:['丰城港',roadZ,approachX])
}
