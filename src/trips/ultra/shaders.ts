/** GLSL of the Ultra level: air, shadows, occlusion, lens. */
export const screen=/* glsl */`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

/** Clear air over Lima at one height of the sun: Rayleigh, dust and ozone, with two orders of scattering. Direction = equirect. */
export const air=/* glsl */`
varying vec2 vUv;
uniform vec3 uSunDir,uBeam;
uniform float uDust;
const float Rg=6360e3,Ra=6420e3;
float exitAt(vec3 p,vec3 d,float r){float b=dot(p,d),c=dot(p,p)-r*r,q=b*b-c;return q<0.?-1.:-b+sqrt(q);}
vec3 density(vec3 p){float h=max(0.,length(p)-Rg);return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25e3)/15e3));}
const vec3 bR=vec3(5.8,13.5,33.1)*1e-6,bO=vec3(.65,1.881,.085)*1e-6;
vec3 lost(vec3 o){return bR*o.x+vec3(4.4e-6*uDust)*1.1*o.y+bO*o.z;}
vec3 toSun(vec3 p){
  float b=dot(p,uSunDir),c=dot(p,p)-Rg*Rg;
  if(b<0.&&b*b>c)return vec3(1e9);
  float l=exitAt(p,uSunDir,Ra);vec3 o=vec3(0.);
  for(int i=0;i<10;i++){float a=float(i)/10.,z=float(i+1)/10.;a*=a;z*=z;o+=density(p+uSunDir*l*(a+z)*.5)*(z-a)*l;}
  return o;
}
void main(){
  float az=(vUv.x-.5)*6.2831853,v=vUv.y*2.-1.,el=sign(v)*v*v*1.5707963;
  vec3 d=vec3(cos(el)*sin(az),max(sin(el),.0012),cos(el)*cos(az));d=normalize(d);
  vec3 p=vec3(0.,Rg+60.,0.);
  float l=exitAt(p,d,Ra),mu=dot(d,uSunDir),g=.76;
  float pR=.0596831*(1.+mu*mu),pM=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  vec3 o=vec3(0.),sum=vec3(0.);
  for(int i=0;i<32;i++){
    float a=float(i)/32.,z=float(i+1)/32.;a*=a;z*=z;
    float s=(z-a)*l;vec3 q=p+d*l*(a+z)*.5,n=density(q)*s;o+=n*.5;
    vec3 dep=toSun(q);
    vec3 one=exp(-lost(o+dep)),two=exp(-lost(o*.6+dep*.38));
    vec3 r=bR*n.x,m=vec3(4e-6*uDust)*n.y;
    sum+=one*(r*pR+m*pM)+two*(r+m)*.0796*1.15;
    o+=n*.5;
  }
  gl_FragColor=vec4(sum*uBeam,1.);
}`;

/** What every sky lookup shares. */
export const skyLib=/* glsl */`
uniform sampler2D uSky,uGrain;
uniform vec3 uSunDir,uBeam,uSunOut,uGround;
uniform vec3 uGlow; // night: what the lamps of the town throw on walls, cars and haze
uniform vec4 uCloud;
vec3 uAir(vec3 d){
  float el=asin(clamp(d.y,-1.,1.))/1.5707963;
  return texture2D(uSky,vec2(atan(d.x,d.z)*.15915494+.5,.5+.5*sign(el)*sqrt(abs(el)))).rgb+uGlow*(.025+.12*exp(-4.*max(0.,d.y)));
}
float uFbm(vec2 p){
  float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);
  for(int i=0;i<6;i++){s+=a*texture2D(uGrain,p).r;p=m*p+.17;a*=.5;}
  return s;
}
/** thin high cloud when clear, the grey lid of Lima when the weather asks for it */
vec3 uSkyColor(vec3 d,float time){
  vec3 c=uAir(vec3(d.x,max(d.y,.004),d.z));
  vec2 q=d.xz/(d.y+.16);
  vec2 warp=vec2(uFbm(q*.0043),uFbm(q*.0043+.37))-.5;
  vec2 w=q*vec2(.0055,.0092)+warp*.032+vec2(time*.00002,0.);
  float n=uFbm(w),toSun=uFbm(w+uSunDir.xz*.0021);
  float cover=mix(.50,.34,uCloud.x);
  float k=smoothstep(cover,cover+.34,n)*smoothstep(.0,.2,d.y);
  float lit=clamp(1.-(toSun-n)*1.6,.6,1.2);
  float glow=pow(max(0.,dot(d,uSunDir)),6.);
  vec3 grey=mix(uAir(vec3(0.,1.,0.)),uSunOut*.24,.6);
  vec3 cloud=grey*lit*(1.05+.9*glow);
  c=mix(c,cloud,k*mix(.5,.9,uCloud.x)*(1.-uCloud.y));
  vec3 lid=uCloud.z*vec3(.93,.97,1.)*(.82+.5*(n-.5)+.28*d.y);
  return mix(c,lid,uCloud.y);
}`;

export const domeVertex=/* glsl */`
varying vec3 vDir;
void main(){vec4 w=modelMatrix*vec4(position,1.);vDir=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;gl_Position.z=gl_Position.w*.9999999;}`;
export const dome=(probe:boolean)=>skyLib+/* glsl */`
varying vec3 vDir;
uniform float time;
void main(){
  vec3 d=normalize(vDir);
  vec3 c=uSkyColor(d,time);
  ${probe?`if(d.y<0.)c=mix(c,uGround,smoothstep(0.,-.07,d.y));
  c=min(c,vec3(6.));`
  :`float s=dot(d,uSunDir);
  c+=uSunOut*(1.-uCloud.y)*(smoothstep(.999955,.99998,s)*9.+exp((s-1.)*5200.)*.9);`}
  gl_FragColor=vec4(c,1.);
}`;

export const sea=skyLib+/* glsl */`
varying vec3 vDir;
uniform float time;
uniform vec4 uHaze;
vec2 slope(vec2 p,float t){
  vec2 s=vec2(0.);float a=1.;
  s+=(texture2D(uGrain,p*.013+vec2(.0031,.0047)*t).rg-.5)*.34;
  s+=(texture2D(uGrain,p*.037+vec2(-.008,.011)*t).rg-.5)*.3;
  s+=(texture2D(uGrain,p*.11+vec2(.021,.017)*t).rg-.5)*.22;
  s+=(texture2D(uGrain,p*.31+vec2(-.04,.052)*t).rg-.5)*.12;
  return s;
}
void main(){
  vec3 w=vDir+cameraPosition;float r=length(vDir);vec3 v=-vDir/r;
  float far=1./(1.+r*r*.00002);
  vec2 s=slope(w.xz,time)*mix(.35,1.,far);
  float swell=sin(dot(w.xz,vec2(-.115,.142))-time*.72+texture2D(uGrain,w.xz*.004).r*5.);
  s+=vec2(-.63,.77)*swell*.05;
  vec3 n=normalize(vec3(s.x,1.,s.y));
  float f=.02+.98*pow(1.-max(0.,dot(n,v)),5.);
  vec3 m=reflect(-v,n);m.y=abs(m.y)+.01;m=normalize(m);
  vec3 up=uAir(vec3(0.,1.,0.));
  vec3 body=(uSunOut*max(0.,uSunDir.y)+up*3.)*vec3(.0065,.024,.027);
  vec3 c=mix(body,mix(uAir(m),vec3(uCloud.z),uCloud.y),f);
  vec3 h=normalize(v+uSunDir);float rough=mix(900.,170.,1.-far);
  c+=uSunOut*(1.-uCloud.y)*pow(max(0.,dot(n,h)),rough)*rough*.012*(.04+f);
  float foam=smoothstep(.62,.8,texture2D(uGrain,w.xz*.05+vec2(.01,-.02)*time).r*.6+texture2D(uGrain,w.xz*.19).g*.4)*smoothstep(.5,1.,swell);
  c=mix(c,(uSunOut*uSunDir.y+up*3.)*.24,foam*.5);
  c=mix(uAir(vec3(-v.x,.03,-v.z)),c,exp(-r*uHaze.x));
  gl_FragColor=vec4(c,1.);
}`;

/** Light received by a surface. Included once in each material by light(). */
export const lightLib=/* glsl */`
precision highp sampler2DShadow;
uniform highp sampler2DShadow uShadow;
uniform mat4 uCascade[4];
uniform vec4 uTexel;
uniform sampler2D uOcclusion,uOpen,uTops;
uniform vec2 uPixel;
uniform vec4 uField;
uniform vec3 uBounce;
uniform vec4 uHaze;
uniform float uLamps;
${skyLib}
float uNoise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 uWorld(vec3 view){return cameraPosition-view*mat3(viewMatrix);}
float uSunlight(vec3 p,vec3 n){
  float dice=uNoise(gl_FragCoord.xy);
  for(int i=0;i<4;i++){
    float t=uTexel[i];
    vec3 q=(uCascade[i]*vec4(p+n*t*(1.4+1.6*(1.-abs(dot(n,uSunDir)))),1.)).xyz;
    vec2 e=abs(q.xy-.5);float m=max(e.x,e.y);
    if(m>.488-.05*dice)continue;
    if(q.z>=1.)return 1.;
    vec2 tile=vec2(i&1,i>>1)*.5;
    float spread=max(.00031,.045/(t*2048.))*.5,a=dice*6.2831853,s=0.;
    for(int k=0;k<14;k++){
      float r=sqrt((float(k)+.5)/14.),b=a+float(k)*2.3999632;
      s+=texture(uShadow,vec3(q.xy*.5+tile+vec2(cos(b),sin(b))*r*spread*1.9,q.z-.00004*float(i+1)));
    }
    return s/14.;
  }
  return 1.;
}
/** share of the sky over a point of the street or of a wall */
float uOpenSky(vec3 p,vec3 n){
  vec2 q=(p.xz+n.xz*1.6-uField.xy)*uField.z;
  vec2 e=abs(q-.5);
  vec4 v=texture2D(uOpen,q);
  float h=p.y-1.85,o=h<5.?mix(v.x,v.y,clamp((h-1.)/4.,0.,1.)):h<12.?mix(v.y,v.z,(h-5.)/7.):mix(v.z,v.w,clamp((h-12.)/13.,0.,1.));
  o=min(1.,o*(2.-clamp(n.y,0.,1.)));
  return mix(o,1.,smoothstep(.42,.5,max(e.x,e.y)));
}
/** what a smooth surface sees along r: sky, or the house over the road */
vec4 uMirror(vec3 p,vec3 r){
  if(r.y>.75)return vec4(0.);
  float t=2.;
  for(int i=0;i<18;i++){
    vec3 q=p+r*t;vec2 c=(q.xz-uField.xy)*uField.z;
    if(max(abs(c.x-.5),abs(c.y-.5))>.49)break;
    float top=texture2D(uTops,c).r;
    if(q.y<top){
      vec2 bay=vec2(dot(q.xz,vec2(.31,.29)),(q.y-1.85)*.3125);
      vec2 b=abs(fract(bay)-.5);float pane=(1.-smoothstep(.16,.34,b.x))*(1.-smoothstep(.12,.32,b.y))*(1.-smoothstep(15.,60.,t));
      vec3 wall=uBounce*mix(vec3(1.5,1.36,1.16),vec3(.5,.54,.6),pane*.6)*(.75+.5*fract(dot(floor(q.xz*.09),vec2(.37,.71))));
      return vec4(wall,1.);
    }
    t*=1.27;t+=.35;
  }
  return vec4(r.y<0.?uBounce*.55:vec3(0.),step(r.y,0.));
}
vec3 uDistance(vec3 c,vec3 view){
  float r=length(view);vec3 d=(-view/r)*mat3(viewMatrix);
  float low=exp(-max(0.,cameraPosition.y-2.+d.y*r*.5)*uHaze.y);
  float k=exp(-r*uHaze.x*low);
  k*=1.-smoothstep(uHaze.z,uHaze.w,r);
  vec3 far=mix(uAir(normalize(vec3(d.x,max(d.y,.02)+.02,d.z))),vec3(uCloud.z)*vec3(.93,.97,1.)*.86,uCloud.y);
  return mix(far,c,k);
}
`;

/** Horizon based occlusion and the last hand's breadth of the sun shadow, from the depth pre-pass. */
export const occlusion=/* glsl */`
varying vec2 vUv;
uniform highp sampler2D uDepth;
uniform mat4 uUnproject,uProject;
uniform vec3 uSunView;
uniform vec2 uSize;
vec3 at(vec2 q){vec4 p=uUnproject*vec4(vec3(q,textureLod(uDepth,q,0.).r)*2.-1.,1.);return p.xyz/p.w;}
float dice(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  float z=textureLod(uDepth,vUv,0.).r;
  if(z>=1.){gl_FragColor=vec4(1.,1.,1.,1.);return;}
  vec3 p=at(vUv);vec2 px=1./uSize;
  vec3 r=at(vUv+vec2(px.x,0.))-p,l=p-at(vUv-vec2(px.x,0.)),u=at(vUv+vec2(0.,px.y))-p,d=p-at(vUv-vec2(0.,px.y));
  vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
  vec3 v=normalize(-p);
  p+=n*(.004+.0012*-p.z);
  float R=1.9,reach=min(.16,R*uProject[1][1]*.5/-p.z),e=dice(gl_FragCoord.xy),e2=dice(gl_FragCoord.yx+17.3),sum=0.;
  for(int i=0;i<5;i++){
    float a=(float(i)+e)*.62831853;vec2 dir=vec2(cos(a),sin(a));
    vec3 D=vec3(dir,0.),T=D-v*dot(D,v),A=cross(D,v);
    vec3 N=n-A*(dot(n,A)/max(dot(A,A),1e-5));float len=length(N);
    float g=acos(clamp(dot(N,v)/max(len,1e-4),-1.,1.))*sign(dot(T,N));
    vec2 h=vec2(cos(g-1.5707963),cos(g+1.5707963));
    for(int side=0;side<2;side++){
      float s=side==0?-1.:1.,c=side==0?h.x:h.y;
      for(int k=0;k<7;k++){
        float t=(float(k)+e2)/7.;t*=t;
        vec2 q=vUv+s*dir*vec2(uSize.y/uSize.x,1.)*(t*reach+px.y*1.5);
        vec3 w=at(q)-p;float m=length(w);
        float k1=clamp(1.-(m-R*.55)/(R*.45),0.,1.);
        c=max(c,mix(side==0?h.x:h.y,dot(w,v)/max(m,1e-4),k1));
      }
      if(side==0)h.x=c;else h.y=c;
    }
    float h0=-acos(clamp(h.x,-1.,1.)),h1=acos(clamp(h.y,-1.,1.));
    h0=g+max(h0-g,-1.5707963);h1=g+min(h1-g,1.5707963);
    sum+=len*.25*((cos(g)+2.*h0*sin(g)-cos(2.*h0-g))+(cos(g)+2.*h1*sin(g)-cos(2.*h1-g)));
  }
  float ao=clamp(sum/5.,0.,1.);
  // contact: march towards the sun over the shared depth
  float hit=0.,span=mix(.35,1.1,clamp(-p.z/40.,0.,1.));
  for(int i=0;i<14;i++){
    vec3 q=p+uSunView*span*(float(i)+e)/14.;vec4 c=uProject*vec4(q,1.);vec2 w=c.xy/c.w*.5+.5;
    if(w.x<0.||w.y<0.||w.x>1.||w.y>1.)break;
    float behind=at(w).z-q.z;
    if(behind>.012+.0008*-p.z&&behind<.3){hit=1.-float(i)/18.;break;}
  }
  gl_FragColor=vec4(ao,1.-hit,0.,1.);
}`;
export const smoothOcclusion=/* glsl */`
varying vec2 vUv;
uniform sampler2D uIn;uniform highp sampler2D uDepth;uniform vec2 uStep,uLens;
float far(vec2 q){return uLens.x*uLens.y/(uLens.y-textureLod(uDepth,q,0.).r*(uLens.y-uLens.x));}
void main(){
  float z=far(vUv);vec2 s=vec2(0.);float w=0.;
  float slope=(far(vUv+uStep)-far(vUv-uStep))*.5;
  for(int i=-4;i<=4;i++){
    vec2 q=vUv+uStep*float(i);
    float k=exp(-float(i*i)*.09)*max(0.,1.-abs(far(q)-z-slope*float(i))/(z*.012+.03));
    s+=textureLod(uIn,q,0.).rg*k;w+=k;
  }
  gl_FragColor=vec4(w>0.?s/w:textureLod(uIn,vUv,0.).rg,0.,1.);
}`;

/** Height field of the houses round the player to the open share of the sky at 1, 5, 12 and 25 m. */
export const openSky=/* glsl */`
varying vec2 vUv;
uniform sampler2D uTops;uniform float uWidth;
void main(){
  vec4 h=1.85+vec4(1.,5.,12.,25.),s=vec4(0.);
  for(int i=0;i<16;i++){
    float a=(float(i)+.5)*.39269908;vec2 d=vec2(cos(a),sin(a));vec4 m=vec4(0.);float t=1.1;
    for(int k=0;k<15;k++){
      float top=texture2D(uTops,vUv+d*t/uWidth).r;
      m=max(m,(top-h)/t);t=t*1.3+.4;
    }
    s+=1./(1.+m*m);
  }
  gl_FragColor=s/16.;
}`;

export const bloomDown=/* glsl */`
varying vec2 vUv;uniform sampler2D uIn;uniform vec2 uStep;uniform float uFirst;
vec3 t(vec2 o){vec3 c=min(texture2D(uIn,vUv+o*uStep).rgb,vec3(40.));return max(c,vec3(0.));}
float w(vec3 c){return uFirst>.5?1./(1.+max(c.r,max(c.g,c.b))):1.;}
void main(){
  vec3 a=t(vec2(-1.,-1.)),b=t(vec2(1.,-1.)),c=t(vec2(-1.,1.)),d=t(vec2(1.,1.)),e=t(vec2(0.));
  float wa=w(a),wb=w(b),wc=w(c),wd=w(d),we=w(e)*2.;
  gl_FragColor=vec4((a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we),1.);
}`;
export const bloomUp=/* glsl */`
varying vec2 vUv;uniform sampler2D uIn,uSame;uniform vec2 uStep;uniform float uMix;
vec3 t(float x,float y){return texture2D(uIn,vUv+vec2(x,y)*uStep).rgb;}
void main(){
  vec3 c=t(0.,0.)*4.+(t(-1.,0.)+t(1.,0.)+t(0.,-1.)+t(0.,1.))*2.+t(-1.,-1.)+t(1.,-1.)+t(-1.,1.)+t(1.,1.);
  gl_FragColor=vec4(mix(texture2D(uSame,vUv).rgb,c/16.,uMix),1.);
}`;
/** Meter: mean of the logarithm, centre weighted, the sky counts less. */
export const meter=/* glsl */`
varying vec2 vUv;uniform sampler2D uIn,uWas;uniform float uRate,uKey;uniform vec2 uRange;
void main(){
  float s=0.,n=0.;
  for(int j=0;j<16;j++)for(int i=0;i<16;i++){
    vec2 q=(vec2(i,j)+.5)/16.;float l=dot(texture2D(uIn,q).rgb,vec3(.2126,.7152,.0722));
    float w=(1.-.6*smoothstep(.55,.8,q.y))*(1.-.55*smoothstep(.2,.7,length(q-.5)));
    s+=log2(max(l,1e-4))*w;n+=w;
  }
  float ev=clamp(uKey/exp2(s/n),uRange.x,uRange.y),was=texture2D(uWas,vec2(.5)).r;
  gl_FragColor=vec4(was>0.?mix(was,ev,uRate):ev,0.,0.,1.);
}`;
/** The film curve of the main game (gfx/shaders/final.wgsl), so that a trip and Miraflores look like one picture. */
export const develop=/* glsl */`
varying vec2 vUv;
uniform sampler2D uIn,uBloom,uMeter;
uniform vec2 uStep;uniform vec4 uCurve;uniform vec3 uGrade;uniform float uSeed;uniform float uSharp;
vec3 film(vec3 x){
  float a=uCurve.x,m=uCurve.y,l=uCurve.z,c=uCurve.w,l0=(1.-m)*l/a,S0=m+l0,S1=m+a*l0,C2=a/(1.-S1);
  vec3 w0=1.-smoothstep(vec3(0.),vec3(m),x),w2=step(vec3(S0),x),w1=1.-w0-w2;
  return m*pow(max(x,vec3(0.))/m,vec3(c))*w0+(m+a*(x-m))*w1+(1.-(1.-S1)*exp(-C2*(x-S0)))*w2;
}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 tone(vec3 c0){
  vec3 c=mat3(.890,.040,.045,.070,.915,.085,.040,.045,.870)*max(c0,vec3(0.));
  float l=lum(c);vec3 g=c*(film(vec3(l)).x/max(l,1e-6));
  vec3 v=mix(film(c),min(g,vec3(1.)),.25);
  return max(mat3(1.106,-.043,-.046,-.071,1.086,-.088,-.035,-.043,1.134)*v,vec3(0.));
}
vec3 soft(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}
vec3 hard(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),1e-3);}
/** area average that is tone aware, so that bright sky does not eat thin things */
vec3 take(vec2 q){
  vec3 s=vec3(0.);
  s+=soft(texture2D(uIn,q+uStep*vec2(-.25,-.25)).rgb);s+=soft(texture2D(uIn,q+uStep*vec2(.25,-.25)).rgb);
  s+=soft(texture2D(uIn,q+uStep*vec2(-.25,.25)).rgb);s+=soft(texture2D(uIn,q+uStep*vec2(.25,.25)).rgb);
  return s*.25;
}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  float ev=texture2D(uMeter,vec2(.5)).r;
  vec3 m=take(vUv);
  vec3 n=take(vUv+vec2(0.,uStep.y)),s=take(vUv-vec2(0.,uStep.y)),e=take(vUv+vec2(uStep.x,0.)),w=take(vUv-vec2(uStep.x,0.));
  vec3 lo=min(m,min(min(n,s),min(e,w))),hi=max(m,max(max(n,s),max(e,w)));
  vec3 c=clamp(m+(m*4.-n-s-e-w)*uSharp,lo,hi);
  c=hard(c);
  c=mix(c,texture2D(uBloom,vUv).rgb,.045)*ev;
  vec2 o=vUv-.5;c*=1.-.16*smoothstep(.10,.60,dot(o,o));
  vec3 v=tone(c);
  v=mix(1.055*pow(max(v,vec3(1e-6)),vec3(1./2.4))-.055,v*12.92,step(v,vec3(.0031308)));
  v=mix(v,v*v*(3.-2.*v),uGrade.y-1.);v=max(mix(vec3(lum(v)),v,uGrade.x),vec3(0.));
  float r=hash(gl_FragCoord.xy+uSeed);
  v+=(r-.5)*(.012*(1.-.6*lum(v))+1./255.);
  gl_FragColor=vec4(v,1.);
}`;
