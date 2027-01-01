// Metres from the centre of the fifth shed. Both meshes and collision use
// these footprints. The strip through both freight doors stays unobstructed.
export const cooler={x:5.467,z:3.873,spout:1.277,cup:1.12}
export const bed={x:4.37,z:-3.38,w:1.96,d:2.28,top:.57}
export const screen={x:-4.63,y:1.265,z:-.806,w:2.29,h:1.259}
export const sofa={x:screen.x,z:3.226,top:.484}
export const entry={x:-1.69,z:1.45,yaw:-1.48,pitch:.138}
export const bookPickup={x:-5.98,z:-.072,yaw:-.35}
export const wake={x:2.79,z:-2.86,yaw:-2.3}
export const pendants=[[-4,1.45],[-4.98,-3.07],[3.9,2.3],[3.65,-2.23]]
export const rooms=[
 [bed.x,bed.z,bed.w,bed.d,bed.top,'bed'],
 [4.37,-4.62,2.16,.16,1.32,'headboard'],
 [5.97,-4.16,.68,.68,1.04,'lamp'],
 [6.365,-1.32,.60,2.13,2.5,'robe'],
 [4.045,.08,5.37,.16,3.14,'bedwall'],
 [1.45,-3.61,.14,2.34,2.64,'screen'],
 [-5.14,-1.29,3.18,.16,2.98,'bathwall'],
 [-3.63,-1.83,.16,.96,2.83,'jamb'],
 [-3.63,-4.23,.16,1.08,2.83,'jamb'],
 [-5.05,-4.27,.8,.9,.96,'wc'],
 [-4.45,-1.74,1.36,.69,.91,'sink'],
 [-6.14,-4.02,1.02,.88,2.28,'shower'],
 [-2.31,-4.31,1.99,.74,.85,'desk'],
 [-2.06,-3.52,.62,.55,.89,'chair'],
 [-4.63,-.89,2.83,.56,1.98,'tv'],
 [-6.35,-.82,.56,.73,1.64,'shelf'],
 [-4.49,4.36,3.32,.62,.72,'console'],
 [-6.42,3.63,.49,1.94,.94,'side'],
 [-4.49,3.51,3.32,1.02,1.02,'sofa'],
 [-4.49,1.68,1.79,.81,.71,'tea'],
 [-6.51,1.19,.36,2.68,2.55,'catch'],
 [-2.12,3.97,.59,.59,1.47,'plant'],
 [6.14,3.98,1,.99,2.12,'fridge'],
 [6.25,1.86,.89,3.09,.94,'stove'],
 [3.63,2.65,1.91,1.08,.81,'table'],
 [3.63,3.54,.69,.61,.56,'stool'],
 [3.41,.39,2.94,.44,2.25,'trophy'],
 ...[-1,1].flatMap(s=>[[s*1.82,4.5,.38,.59,2.57,'switch'],[s*1.82,-4.5,.38,.59,2.57,'switch']])
]
export const yard=[[-4.42,5.96,3.76,.37,.75],[4.42,5.96,3.76,.37,.75],
 [-6.26,5.4,.36,.86,.86],[6.26,5.4,.36,.86,.86]]
export const porchPosts=[-1,1].map(s=>[s*2.59,5.81,.155,.16,2.91])
export const porchRails=[-1,1].map(s=>[s*4.44,5.7,3.67,.11,2.64])
// The window reveals and high cabinets can hide a camera above the counter.
export const highFittings=[
 [6.46,1.86,.52,3.02,2.61],[-2.31,-4.54,2,.38,2.2],[-4.45,-1.47,1.05,.12,2.24],
 ...[-1,1].flatMap(s=>[-1,1].map(t=>[s*4.59,t*4.56,2.95,.46,2.12]))
]
// Reach from the usable face only, including when against a partition.
const spots=[
 ['bed',4.37,-1.78,1.48,.76],['bed',2.97,-3.06,.58,.93],['bed',5.8,-3.03,.47,.55],
 ['desk',-2.39,-3.21,1.25,1],['shower',-6.02,-3.16,.68,1],['wc',-4.92,-3.17,.95,.94],
 ['tea',-3.15,1.62,.82,.79],['tea',-4.46,1.13,1.31,.56],
 ['sofa',-4.49,2.68,1.96,.55],['tv',-4.63,-.02,1.98,.93],
 ['catch',-5.93,1.39,.7,1.57],['stove',5.37,1.91,.82,1.65],
 ['fridge',5.3,3.98,.92,.8],['trophy',3.32,1.09,1.82,.84],
 ['robe',5.48,-1.2,.62,.93],['table',3.63,2.78,1.66,1.59]
]
export function siteAt(x,z){
 if(Math.abs(x)>6.7||Math.abs(z)>5.15)return
 if(Math.abs(z)>3.5&&Math.abs(x)<1.63)return 'switch'
 if(Math.abs(x)<1.15||Math.abs(z)>4.77)return
 if(x< -5.57&&z>=-.55&&z<.54)return 'book'
 let best=Infinity,site
 for(const [id,u,v,w,d] of spots){
   const a=Math.abs((x-u)/w),b=Math.abs((z-v)/d)
   if(a<=1&&b<=1&&a*a+b*b<best){best=a*a+b*b;site=id}
 }
 return site
}
