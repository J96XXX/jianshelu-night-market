// One 1000 × 220 cell of the quay's existing emissive atlas. The accent
// strokes and the entire cat are vector paths, independent of emoji support.
export const houseName='恶搞之家'
export function drawHomeSign(c,[x,y,w,h]){
 c.save()
 c.translate(x,y)
 c.scale(w/1000,h/220)
 c.beginPath();c.rect(0,0,1000,220);c.clip()
 const ink='#171e33',cream='#ffefbc',coral='#ff654c',aqua='#68ffed',gold='#ffb338'
 const rect=(x,y,w,h,r,color)=>{
   c.fillStyle=color
   if(!r){c.fillRect(x,y,w,h);return}
   // arcTo also works on older embedded WebViews without roundRect.
   c.beginPath();c.moveTo(x+r,y)
   c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r)
   c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r)
   c.closePath();c.fill()
 }
 const oval=(x,y,rx,ry,color)=>{
   c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fill()
 }
 function stroke(color,size,...points){
   c.strokeStyle=color;c.lineWidth=size;c.beginPath();c.moveTo(...points.shift())
   for(const p of points)p.length===2?c.lineTo(...p):c.bezierCurveTo(...p)
   c.stroke()
 }
 c.lineCap=c.lineJoin='round'
 rect(0,0,1000,220,0,'#0a1728')
 c.shadowColor='#00dcb7';c.shadowBlur=12
 rect(10,9,980,202,37,aqua)
 c.shadowBlur=0
 rect(15,14,970,192,33,'#123648')
 for(let i=0;i<5;i++){
   rect(32+i*189,23,130,4,2,'#2b5557')
   rect(75+i*184,193,145,4,2,'#2b5557')
 }
 for(const side of [-1,1])for(let i=-2;i<=2;i++)
   oval(500+side*466,110+i*27,5,5,i%2?coral:cream)
 // Chunky lettering, an offset lacquer edge, four lit faces.
 c.textAlign='center';c.textBaseline='middle'
 c.font='900 153px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif'
 for(let i=0;i<4;i++){
   c.save();c.translate(142+i*167+(i>1?216:0),107);c.rotate(i%2?.028:-.038)
   const ch=houseName[i]
   c.strokeStyle=ink;c.lineWidth=18;c.strokeText(ch,0,6,152)
   c.strokeStyle='#d24738';c.lineWidth=10;c.strokeText(ch,0,6,152)
   c.fillStyle=i<2?cream:'#ffda63';c.shadowColor='#ff934b';c.shadowBlur=9
   c.fillText(ch,0,0,152)
   c.restore()
 }
 // Winking harbour tabby licking its chops.
 c.translate(500,110);c.rotate(-.11)
 oval(0,0,95,95,ink);oval(0,0,90,90,coral);oval(0,0,84,84,'#ff9760')
 for(const s of [-1,1]){
   c.save();c.scale(s,1)
   for(const [size,color] of [[15,ink],[5,gold]]){
     stroke(color,size,[66,-8],[72,-75],[21,-47])
     c.fillStyle=color;c.fill()
   }
   stroke(coral,7,[57,-31],[62,-55],[44,-41])
   c.restore()
 }
 oval(0,5,78,69,ink);oval(0,5,71,62,gold)
 for(let i=-1;i<=1;i++)stroke('#ad4826',8,[i*23,-45+5*Math.abs(i)],[i*18,-28])
 for(const s of [-1,1]){
   oval(s*50,16,11,6,coral);oval(s*19,30,29,23,cream)
   for(const j of [0,1])stroke(ink,5,[s*57,24+j*9],[s*97,15+29*j])
 }
 oval(-30,-4,15,21,ink);oval(-34,-11,6,7,'white')
 stroke(ink,9,[45,-17],[21,-2],[45,0])
 stroke(ink,8,[-6,11],[0,15],[6,11])
 oval(10,42,23,19,ink)
 stroke(ink,30,[10,43],[10,80,42,81,42,56])
 stroke('#ff607b',20,[10,43],[10,80,42,81,42,56])
 stroke(ink,6,[-32,23],[-24,40,-5,36,0,20],[9,35,26,37,34,21])
 c.restore()
}
