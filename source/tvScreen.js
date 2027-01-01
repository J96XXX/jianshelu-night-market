import * as T from 'three'
import {screen} from './homeLayout.js'
import {channels,fitVideo} from './tvMedia.js'

function layer(w,h,props){
 return new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({toneMapped:false,...props}))
}

export function mountTelevision(root,bay){
 const {w,h,x,y,z}=screen
 const panel=new T.Group()
 panel.position.set(x,y,z)
 panel.visible=false
 root.add(panel)
 // Only the glass and standby LED are needed before the first visit.
 const glass=layer(w+.002,h+.002,{color:0x010204})
 glass.position.set(x,y,z-.004)
 const led=new T.Mesh(new T.CircleGeometry(.011,10),new T.MeshBasicMaterial({color:0xff1711}))
 led.position.set(x+1.036,y-.649,z-.007)
 let display
 Object.defineProperty(bay,'television',{configurable:true,get(){return display??=createDisplay(panel)}})
 return {glass,led,show(hidden){
   glass.visible=!hidden
   panel.visible=bay.tv&&!hidden
   led.visible=!hidden&&!bay.tv
 }}
}

function label(w,h){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 map.generateMipmaps=false
 map.minFilter=T.LinearFilter
 return {map,c:canvas.getContext('2d')}
}
function station(c,i){
 c.clearRect(0,0,352,84)
 c.fillStyle='rgba(4,18,27,.72)'
 c.fillRect(0,0,352,84)
 c.fillStyle='#cd4029';c.fillRect(0,0,84,84)
 c.textAlign='center';c.fillStyle='#fff6e3'
 c.font='bold 59px KaiTi, serif';c.fillText('丰',42,62)
 c.font='bold 38px sans-serif';c.fillText(channels[i].name,185,56)
 c.fillStyle='#93eee0';c.font='bold 41px monospace';c.fillText('0'+(i+1),306,56)
}
function noSignal(c){
 const sky=c.createLinearGradient(0,0,0,450)
 sky.addColorStop(0,'#142639');sky.addColorStop(1,'#366271')
 c.fillStyle=sky;c.fillRect(0,0,800,450)
 // A quiet harbour test card for a missing channel. No busy animation.
 c.fillStyle='#edb875';c.beginPath();c.arc(625,339,70,0,Math.PI*2);c.fill()
 for(let j=0;j<4;j++){
   c.beginPath()
   for(let x=0;x<=800;x+=4)c.lineTo(x,328+j*23+12*Math.cos(x*.017+j)+7*Math.sin(x*.022))
   c.lineTo(800,450);c.lineTo(0,450);c.fillStyle=['#386570','#284b5d','#193848','#112c40'][j];c.fill()
 }
 for(const [i,hue] of ['#fff1ce','#f1ba62','#63c9c4','#83bf88','#cb8db4','#cc5a52','#4b6998'].entries()){
   c.fillStyle=hue;c.fillRect(316+i*24,119,24,12)
 }
 c.textAlign='center'
 c.fillStyle='#fff4da';c.font='bold 48px sans-serif';c.fillText('暂无信号',400,206)
 c.fillStyle='#c1e3df';c.font='26px sans-serif';c.fillText('切换频道，或重新开机再试',400,259)
}
function createDisplay(panel){
 const {w,h}=screen,stamp=label(352,84)
 const osd=layer(.52,.124,{map:stamp.map,transparent:true,depthWrite:false})
 osd.position.set(.31-w/2,h/2-.107,.004)
 const view=layer(1,1,{})
 panel.add(view,osd)
 const pixels=new Uint8Array(192*108*4)
 const noise=new T.DataTexture(pixels,192,108)
 let card,last=-1,mode,age=0,frame=0
 function picture(signal,i,texture){
   mode=signal
   panel.visible=mode!=='off'
   if(!panel.visible){view.material.map=null;return}
   if(last!==i){
     station(stamp.c,i)
     stamp.map.needsUpdate=true
     last=i
   }
   age=frame=0
   osd.visible=true;osd.material.opacity=1
   let width=w,height=h
   if(signal==='playing'){
     const v=texture.image
     ;[width,height]=fitVideo(w,h,v.videoWidth/v.videoHeight)
   }else if(signal==='missing'){
     if(!card){card=label(800,450);noSignal(card.c)}
     texture=card.map
   }else texture=noise
   view.scale.set(width,height,1)
   if(view.material.map!==texture){
     view.material.map=texture
     view.material.needsUpdate=true
   }
   tick(0)
 }
 function tick(dt){
   age+=dt
   if(mode==='playing'){
     osd.material.opacity=1-T.MathUtils.smoothstep(age,2.2,2.65)
     osd.visible=osd.material.opacity>0
   }
   if(mode!=='snow'||(frame-=dt)>0)return
   frame=1/16
   for(let k=0;k<pixels.length;k+=4){
     const a=Math.random()
     pixels[k]=pixels[k+1]=pixels[k+2]=4+128*a*a
     pixels[k+3]=255
   }
   noise.needsUpdate=true
 }
 return {picture,tick}
}
