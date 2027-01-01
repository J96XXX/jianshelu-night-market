import {diningCenters,PART} from './marketRegions.js'

// No extra colour map. All lettering is read once with its original UV
// and anisotropic filtering. The optical layers are applied after lighting.
export const panelVertex=`
  attribute vec2 panelSize;
  flat out vec2 vPanel;
`
export const panelFragment=`
  flat in vec2 vPanel;
  uniform float surfaceDetail;

  vec3 lightbox(vec3 color,vec3 emitted,vec3 n,vec3 v,vec2 uv,vec3 p,float d,float night){
    bool roundPanel=vPanel.x==0.;
    vec2 size=roundPanel?vec2(1.4):vPanel;
    vec2 edge=(.5-abs(uv-.5))*size;
    float border=roundPanel?(.5-length(uv-.5))*1.4:min(edge.x,edge.y);
    float aa=max(.0007,.55*fwidth(border));
    float reach=mix(8.,19.,surfaceDetail);
    float amount=1.-smoothstep(.53*reach,reach,d);
    if(amount<=0.)return color;

    float box=roundPanel?1.:smoothstep(1.25,2.15,p.y);
    float rim=min(size.x,size.y)*.032;
    rim=clamp(rim,.006,.024)*mix(.58,1.,box);
    float resolved=1.-smoothstep(.65,2.5,aa/rim);
    float frame=(1.-smoothstep(rim-aa,rim+aa,border))*resolved;
    float lip=1.-smoothstep(0.,.004+aa,abs(border-rim*.70));
    float inner=1.-smoothstep(0.,.009+aa,abs(border-rim*1.36));
    float grazing=1.-clamp(abs(dot(n,v)),0.,1.);
    vec3 r=reflect(-v,n);
    float stripe=abs(r.y+.24*r.x+.16*r.z+.085);
    float reflection=1.-smoothstep(.015,.16,stripe);
    vec3 chrome=mix(vec3(.063,.050,.046),vec3(.32,.34,.37),.46+.4*r.y);
    chrome+=vec3(.85,.75,.56)*(lip*.74+.58*reflection+.24*grazing);

    // Acrylic sheet, brighter just inside the extrusion. Slow modulation
    // suggests diffusion over the lamps without adding light to black ink.
    float wall=1.-smoothstep(.008,.11,max(border-rim,0.));
    float diffuser=.53+.47*cos((uv.y-.5)*5.2);
    float grain=0.;
    if(surfaceDetail>.5&&aa<.006)grain=(noise(uv*size*320.)-.5)*(1.-smoothstep(.001,.006,aa));
    vec3 face=color*(1.-.15*resolved*inner+.045*grain);
    face+=emitted*(.10+.33*night)*box*(.52*diffuser+.46*wall);
    float film=.012+.055*grazing*grazing+.062*reflection;
    face+=vec3(.80,.91,1.)*film*(.65+.35*box);
    // The print remains untouched. Darken the silicone bead behind the
    // cover, then catch two reflected shop tubes at grazing angles.
    if(!roundPanel){
      float bead=1.-smoothstep(.001,.005+aa,abs(border-rim*1.18));
      float channel=abs(r.y+.21*r.z-.11*r.x-.31);
      float tubes=1.-smoothstep(.005,.022+aa,abs(channel-.043));
      vec3 foil=vec3(.86,.57,.28)*smoothstep(.66,.98,r.z)+vec3(.29,.58,.83);
      face*=1.-.26*bead*resolved;
      face+=foil*(.023+.10*grazing)*tubes*box*night;
      // Backlit vinyl becomes slightly dimmer between successive lamps.
      float span=max(.28,size.x/max(1.,floor(size.x/.48+.5)));
      float bays=.5-.5*cos(6.283185*uv.x*size.x/span);
      face+=emitted*(bays-.53)*.19*box*night;
      if(surfaceDetail>.5&&aa<.012){
        vec2 delta=edge-vec2(rim*.61);
        float screw=1.-smoothstep(.003,.006+aa,length(delta));
        float slot=1.-smoothstep(.0004,.0012+aa,abs(delta.x+.62*delta.y));
        chrome=mix(chrome,vec3(.63,.57,.49)*(1.-.84*slot),screw*resolved);
        float wipe=noise(vec2(uv.x*size.x*8.,uv.y*size.y*1.6));
        face*=1.-.17*wall*smoothstep(.44,.85,wipe);
      }
    }
    return mix(color,mix(face,chrome,frame),amount);
  }
`

export const marketVertex=`
  attribute float marketId;
  flat out int vPart;
  out vec2 vLocal;
  const vec2 tablePos[${diningCenters.length}]=vec2[${diningCenters.length}](
    ${diningCenters.map(([x,z])=>'vec2('+x+','+z+')').join(',')}
  );
  void locatePart(vec3 p){
    int code=int(marketId);
    vPart=code>>2;
    vLocal=vec2(float(code&1),float((code>>1)&1));
    if(vPart>=${PART.SEAT}){
      int seat=vPart-${PART.SEAT};
      vLocal=p.xz-tablePos[seat>>1]-vec2(0.,(seat&1)==0?-.77:.77);
    }
  }
`

export const marketFragment=`
  ${Object.entries(PART).map(([k,i])=>'const int PART_'+k+' = '+i+';').join('\n')}
  flat in int vPart;
  in vec2 vLocal;

  int marketLayer(int layer){
    if(vPart==PART_TABLE||vPart==PART_LIP||vPart==PART_SHELF||vPart==PART_BARK)return MAT_WOOD;
    if(vPart==PART_ROLL||vPart==PART_CANVAS)return MAT_PLASTIC;
    if(vPart==PART_TRIM||vPart==PART_BACKING)return MAT_METAL;
    return layer;
  }

  float lineMask(float delta,float radius,float aa){
    return 1.-smoothstep(max(0.,radius-aa),radius+aa,abs(delta));
  }

  // Work in metres. Keep derivatives outside divergent branches and let
  // both the footprint and the graphics preset govern small-scale features.
  void dressMarket(inout Finish f,inout vec3 base,vec3 n,
                   vec3 p,vec3 viewDir,float d,out vec3 sheen){
    float px=max(length(dFdx(p)),length(dFdy(p)));
    sheen=vec3(0.);
    float reach=mix(5.,11.,surfaceDetail);
    float fade=1.-smoothstep(reach*.48,reach,d);
    if(vPart==0||fade<=0.)return;
    float aa=max(.0006,px*.51);
    float fine=surfaceDetail*(1.-smoothstep(.002,.013,px));
    float small=1.-smoothstep(.006,.034,px);
    vec3 r=reflect(-viewDir,n);
    float grazing=1.-clamp(abs(dot(n,viewDir)),0.,1.);
    vec2 uv=vLocal;
    vec2 edge=.5-abs(uv-.5);
    vec2 plane=abs(n.y)>.72?p.xz:vec2(abs(n.x)>abs(n.z)?p.z:p.x,p.y);
    float lamp=1.-smoothstep(.02,.28,abs(r.y+.13*r.z-.18));
    vec3 tint=base;
    float rough=f.rough;

    if(vPart==PART_BARK){
      // Continuous around the trunk: sample both horizontal coordinates
      // and bend the furrows slowly along the height of each branch.
      vec2 bend=vec2(sin(p.y*3.8+p.z),cos(p.y*2.7+p.x));
      float growth=noise(p.xz*18.+bend*.49);
      float groove=1.-smoothstep(.017,.11,abs(growth-.42));
      float fleck=noise(p.xz*64.+bend*2.7);
      float moss=(1.-smoothstep(.19,1.23,p.y))*smoothstep(.31,.73,fleck);
      tint*=.81+.51*growth-.38*groove*small+.26*(fleck-.5)*fine;
      tint=mix(tint,vec3(.058,.076,.027),.48*moss);
      rough=.91;
    }else if(vPart==PART_POST){
      float run=noise(vec2(plane.x*39.,p.y*.94));
      float oxide=smoothstep(.55,.78,.44*run+.35*f.wear+.35*noise(plane*34.));
      float foot=1.-smoothstep(.18,.68,p.y);
      tint=mix(tint,vec3(.15,.057,.023),min(.78,oxide+.44*foot));
      tint*=.81+.26*run;
      rough=.39+.43*oxide+.12*foot;
    }else if(vPart==PART_LETTER){
      // Solid 3D glyphs keep their original emissive colour and silhouette.
      sheen=(.023+.115*lamp+.16*grazing)*base;
    }else if(vPart==PART_TRIM||vPart==PART_BACKING){
      float strip=1.-smoothstep(.008,.05,abs(p.y-3.076));
      if(vPart==PART_BACKING)strip=max(strip,1.-smoothstep(.002,.014,min(edge.x,edge.y)));
      tint+=vec3(.21,.17,.12)*strip;
      sheen=vec3(.9,.63,.42)*(.026+.10*strip+.075*lamp);
      rough=.33;
    }else if(vPart==PART_CANVAS||vPart==PART_ROLL){
      // Waxed fabric stretched over the upper metal cap and rolled at the back.
      float seam=vPart==PART_CANVAS?min(edge.x*1.23,edge.y*2.53):
                  abs(fract(plane.x*1.7)-.5)*.588;
      float along=vPart==PART_CANVAS?(edge.x<edge.y*2.?uv.y*2.53:uv.x*1.23):p.y;
      float hem=lineMask(seam-.034,.019,aa);
      float stitch=lineMask(abs(seam-.034)-.011,.0017,aa)*fine;
      float thread=smoothstep(-.36,.14,sin(along*414.));
      float fold=sin(plane.x*43.+sin(plane.y*6.))*(.5+.5*hem);
      float weave=sin(plane.x*952.)*sin(plane.y*929.)*fine;
      tint*=.95-.22*hem+.085*fold+.095*weave;
      tint+=vec3(.46,.37,.26)*stitch*thread;
      float scallop=.5+.5*cos(plane.x*19.+.47*fold);
      float piping=lineMask(seam-.011,.005,aa);
      tint*=.83+.15*scallop+.064*noise(plane*13.);
      sheen=vec3(.22,.105,.031)*piping*small;
      rough=.86;
    }else if(vPart==PART_TABLE){
      vec2 q=(uv-.5)*vec2(.697,1.022);
      float seed=hash(floor(p.xz+vec2(0.,.5)-q));
      vec2 center=vec2(seed>.5?.213:-.209,mix(.334,-.283,seed));
      float ring=length(q-center);
      float deposit=lineMask(ring-.043,.0027,aa)*(.43+.57*f.height);
      float water=deposit+.27*(1.-smoothstep(.032,.047,ring));
      float other=length(q+vec2(.222,-.129));
      water+=lineMask(other-.035,.0019,aa)*.58;
      float wipe=noise(vec2(length(q+vec2(.73,.08))*98.,q.y*3.))-.5;
      float band=min(edge.x*.697,edge.y*1.022);
      float rubbed=1.-smoothstep(.001,.019+aa,band);
      tint*=1.+.29*wipe*small-.37*water*small;
      tint+=vec3(.055,.041,.026)*rubbed;
      rough=.44+.22*wipe*small-.22*water*small;
      sheen=vec3(.078,.087,.10)*lamp*(.48+water*small+.72*grazing);
    }else if(vPart==PART_TIMBER||vPart==PART_SHELF||vPart==PART_LIP){
      float edgeWear=vPart==PART_SHELF?1.-smoothstep(.008,.067,min(edge.x,edge.y)):0.;
      if(vPart==PART_LIP)edgeWear=1.-smoothstep(.002,.014,abs(p.y-.633));
      float patina=noise(plane*vec2(3.,17.));
      float worn=edgeWear*(.42+.58*patina);
      tint*=.85+.19*patina-.17*f.wear;
      tint+=vec3(.105,.065,.032)*worn;
      rough=.69-.25*worn;
    }else if(vPart>=PART_SEAT||vPart==PART_FROSTED){
      float scuff=0.;
      if(vPart>=PART_SEAT){
        // Rounded-square seat with moulded lip and feet.
        vec2 q=abs(uv)-.118;
        float inset=.05-length(max(q,vec2(0.)))-min(max(q.x,q.y),0.);
        float rim=1.-smoothstep(.002,.017+aa,max(inset,.339-p.y));
        scuff=(rim+.37*(1.-smoothstep(.005,.029,p.y)))*(.32+.68*noise(plane*68.));
      }
      tint=mix(tint,vec3(.80,.71,.63),.32*scuff);
      tint*=.99+.18*(f.height-.5);
      sheen=vec3(.042,.044,.05)*(lamp+.7*grazing);
      rough=.66+.16*f.wear-.23*scuff;
    }else{
      // Steel carts, cooker plates, service hatches and folding tube legs.
      float brush=0.;
      if(fine>0.)brush=(noise(plane*vec2(5.,310.))-.5)*fine;
      float oil=0.;
      if(vPart==PART_WORKTOP||vPart==PART_GRIDDLE){
        float drop=noise(plane*16.+.82*f.height);
        oil=smoothstep(.46,.83,drop+.24*(f.height-.5));
        float inset=min(edge.x*1.15,edge.y*2.42);
        float bead=lineMask(inset-.022,.004,aa)*small;
        if(vPart==PART_GRIDDLE){
          float charred=1.-smoothstep(.12,.62,length((uv-.5)*vec2(1.,1.32)));
          float ribs=lineMask(fract(uv.y*32.)-.5,.086,aa*23.)*small;
          tint*=1.-.50*charred-.30*ribs;
          tint+=vec3(.058,.029,.009)*oil;
          float scrape=abs(length((uv-vec2(.45,.54))*vec2(1.,1.46))-.47);
          float streak=lineMask(scrape-.055*drop,.014,aa);
          sheen+=vec3(.25,.112,.031)*streak*small*lamp;
          rough+=.24*charred-.18*streak*small;
        }
        tint*=vec3(1.)-oil*vec3(.09,.20,.32);
        tint*=1.-.33*bead;
        // Irregular glints across the cooking oil and the rolled edge.
        float glint=smoothstep(.62,.83,drop)*lamp*(.32+.68*small);
        sheen+=vec3(.22,.126,.052)*(oil*lamp+glint);
        sheen+=vec3(.16,.21,.24)*bead*lamp;
      }else if(vPart==PART_CABINET){
        vec2 mm=edge*vec2(1.08,.48);
        float seal=lineMask(min(mm.x,mm.y)-.024,.004,aa);
        float rivet=lineMask(length(mm-vec2(.047)),.008,aa);
        tint*=1.-.48*seal*small;
        sheen+=vec3(.19,.165,.135)*rivet*small;
      }else if(vPart==PART_TUBE){
        float foot=1.-smoothstep(.02,.065,p.y);
        tint*=1.-foot*.52;
        sheen+=vec3(.15,.17,.19)*(.38+.62*lamp)*(1.-foot);
        rough=.27;
      }
      tint*=1.+.29*brush;
      rough=clamp(rough+.24*brush-.17*oil,.20,.82);
      sheen+=vec3(.115,.112,.11)*lamp*(.68+brush+.64*grazing);
    }
    base=mix(base,tint,fade);
    f.rough=mix(f.rough,rough,fade);
    sheen*=fade;
  }
`
