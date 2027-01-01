import {SCAN} from './surfaceMaps.js'

// Reuse the same two array samplers on independent StandardMaterial fixtures.
// Project in metres after instancing so a long rail does not stretch a tile.
// Original enamel, painted scuffs and vertex colours remain underneath.
export function scanFixture(mat,u,kind='metal'){
  if(!u?.surfaceColor)return mat
  const index=SCAN[kind]
  mat.customProgramCacheKey=()=>'fixture/'+index
  mat.onBeforeCompile=shader=>{
    shader.uniforms.fixtureColor=u.surfaceColor
    shader.uniforms.fixtureData=u.surfaceData
    shader.uniforms.fixtureDetail=u.surfaceDetail
    shader.vertexShader='varying vec3 fixturePos;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 fixturePoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        fixturePoint=instanceMatrix*fixturePoint;
      #endif
      fixturePos=(modelMatrix*fixturePoint).xyz;
    `)
    shader.fragmentShader=`
      varying vec3 fixturePos;
      uniform highp sampler2DArray fixtureColor,fixtureData;
      uniform float fixtureDetail;
    `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 outward=abs(inverseTransformDirection(normal,viewMatrix));
      vec3 uAxis=outward.x>max(outward.y,outward.z)?vec3(0.,0.,1.):vec3(1.,0.,0.);
      vec3 vAxis=outward.y>=max(outward.x,outward.z)?vec3(0.,0.,1.):vec3(0.,1.,0.);
      vec2 tile=vec2(dot(fixturePos,uAxis),dot(fixturePos,vAxis))/
        ${kind==='metal'?'vec2(1.1)':kind==='concrete'?'vec2(3.2,1.6)':'vec2(2.8)'};
      vec3 coord=vec3(tile,${index}.);
      vec2 dx=dFdx(tile),dy=dFdy(tile);
      float fade=1.-smoothstep(19.,49.,length(vViewPosition));
      if(fade>0.){
        diffuseColor.rgb*=mix(vec3(1.),textureGrad(fixtureColor,coord,dx,dy).rgb*2.,fade);
        if(fixtureDetail>.5){
          vec3 data=textureGrad(fixtureData,coord,dx,dy).rgb;
          roughnessFactor=mix(roughnessFactor,data.b,.59*fade);
          vec2 slope=data.rg*2.-1.;
          normal=normalize(normal+mat3(viewMatrix)*(uAxis*slope.x+vAxis*slope.y)*(.58*fade));
        }
      }
    `)
  }
  return mat
}
