import {normalizeIntent} from './handFeel.js'

// Pointer moves may arrive several times before a single animation frame.
// Only remeasure after the viewport changes or another drag starts.
export function stickInput(pad,stick,joy){
 let rect
 function invalidate(){rect=null}
 function move(x,y){
   rect??=pad.getBoundingClientRect()
   x-=rect.left+rect.width/2
   y-=rect.top+rect.height/2
   const radius=Math.max(1,Math.min(rect.width,rect.height)*35/112)
   const denom=Math.max(radius,Math.hypot(x,y))
   const intent=normalizeIntent(x/denom,-y/denom)
   joy.x=intent.x;joy.y=intent.y
   stick.style.transform='translate('+joy.x*radius+'px,'+-joy.y*radius+'px)'
 }
 return {move,invalidate}
}

// A cancelled pointer can disappear between dispatch and capture. Never
// record a held command unless its release can return to this element.
export function captureTouch(element,id){
 try{element.setPointerCapture(id);return true}
 catch{return false}
}
