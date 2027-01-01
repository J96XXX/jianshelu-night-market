import {finishSign,oldPaint,reflectiveSign} from './signFinish.js'
import {scanFixture} from './fixtureScans.js'
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

function directionPanel(toPort,turn) {
  const canvas=document.createElement('canvas')
  canvas.width=1536
  canvas.height=320
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#063b43'
  ctx.fillRect(0,0,1536,320)
  ctx.strokeStyle='#dcfff0'
  ctx.lineWidth=6
  ctx.strokeRect(18,18,1500,284)
  ctx.fillStyle='#f3fff7'
  ctx.textAlign='center'
  ctx.font='bold 158px Microsoft YaHei, sans-serif'
  ctx.fillText(toPort?(turn?'左转 · 丰城港':'丰 城 港'):'建设路夜市',768,186)
  ctx.fillStyle='#a4eadc'
  ctx.font='bold 58px Arial'
  ctx.fillText(toPort?(turn?'LEFT  TO  FENGCHENG  PORT':'FENGCHENG  PORT'):'JIANSHE  NIGHT  MARKET',768,264)
  ctx.strokeStyle='#ffeea6'
  ctx.lineWidth=30
  for(const x of [165,1371]){
    ctx.beginPath()
    ctx.moveTo(x,245)
    ctx.lineTo(x,85)
    ctx.moveTo(x-70,158)
    ctx.lineTo(x,85)
    ctx.lineTo(x+70,158)
    ctx.stroke()
  }
  finishSign(ctx,[0,0,1536,320])
 const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return reflectiveSign(map,.89)
}

export function makeGate(toPort,uniforms){
  const group=new T.Group()
  const parts=[]
  function block(x,y,z,w,h,d,hex){
    const g=new T.BoxGeometry(w,h,d).translate(x,y,z)
    const colors=new Float32Array(g.attributes.position.count*3)
    const color=new T.Color(hex)
    for(let i=0;i<colors.length;i+=3)color.toArray(colors,i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(g)
  }
  for(const x of [-3.95,3.95]){
    block(x,2.65,0,.27,5.3,.33,0x264151)
    for(let i=0;i<8;i++)block(x,.08+.16*i,0,.51,.16,.68,i%2?0xffbe4a:0x172838)
    block(x,4.95,0,.49,.57,.51,0x00ffd5)
  }
  block(0,4.46,0,8.4,.24,.44,0x263644)
  block(0,5.13,0,6.7,1.45,.34,0x132635)
  block(0,5.92,0,6.96,.09,.5,0xffda89)
  const metal=new T.MeshStandardMaterial({vertexColors:true,map:oldPaint(),roughness:.51,metalness:.24})
  group.add(new T.Mesh(mergeGeometries(parts),scanFixture(metal,uniforms)))
  for(const side of [-1,1]){
    const outbound=toPort?side<0:side>0
    const mesh=new T.Mesh(new T.PlaneGeometry(6.54,1.36),directionPanel(outbound,toPort&&outbound))
    mesh.onBeforeRender=()=>{mesh.material.emissiveIntensity=.89*(uniforms.lampLevel?.value??1)}
    mesh.rotation.y=side<0?Math.PI:0
    mesh.position.set(0,5.13,side*.18)
    group.add(mesh)
  }
  return group
}
