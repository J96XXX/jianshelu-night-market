import * as T from 'three'

// Cross sections of a shoe last, toe to heel. The wider edge of the toe
// box is medial, and the arch is narrower than the ball of the foot.
export function last(side,sole=false){
 const profile=sole?[
  [-.199,.018,-.065,-.046],[-.191,.041,-.072,-.047],[-.164,.057,-.079,-.05],
  [-.113,.061,-.08,-.05],[-.074,.058,-.08,-.051],[-.029,.048,-.072,-.051],
  [.001,.05,-.08,-.05],[.058,.048,-.08,-.05],[.073,.033,-.078,-.05],[.077,.013,-.074,-.05]
 ]:[
  [-.195,.014,-.054,-.041],[-.18,.044,-.059,-.024],[-.154,.054,-.057,-.016],
  [-.107,.056,-.057,-.009],[-.073,.052,-.057,.012],[-.043,.046,-.057,.049],
  [-.019,.045,-.057,.079],[.025,.046,-.057,.082],[.055,.043,-.057,.061],
  [.071,.027,-.057,.029],[.074,.009,-.057,.008]
 ]
 const verts=[],uv=[],idx=[],cols=12
 const curve=(x,k)=>Math.sign(x)*Math.pow(Math.abs(x),k)
 for(let j=0;j<profile.length;j++){
  const [z,w,b,t]=profile[j]
  for(let i=0;i<cols;i++){
   const a=i*2*Math.PI/cols
   const y=curve(Math.sin(a),sole?.46:.72)
   const x=curve(Math.cos(a),sole?.46:.85)*(1-(sole?0:.19)*Math.max(y,0))
   verts.push(x*w+side*(z<-.15?(z+.15)*.23:0),b+(t-b)*(.5+.5*y),z)
   uv.push(i/cols,(z+.2)*4)
   const q=j*cols+i,r=j*cols+(i+1)%cols
   if(j)idx.push(q-cols,r-cols,q,r-cols,r,q)
  }
 }
 const end=(profile.length-1)*cols
 for(let i=1;i<cols-1;i++)idx.push(0,i+1,i,end,end+i,end+i+1)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(idx)
 g.computeVertexNormals()
 return g
}
