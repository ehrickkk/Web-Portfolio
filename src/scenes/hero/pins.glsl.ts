/**
 * The steel pins. Every number is part of the approved look (A55) and comes unchanged from the preview. One exception:
 * a pin that comes up begins as a point (sz), not at once with a third of its size. At rest nothing is different.
 */

/** cells around the letters, for the shadow */
export const BORDER = 9

export const PIN_SHAPE = `#version 300 es
precision highp float;precision highp int;
layout(location=0)in vec4 p;layout(location=1)in vec3 n;layout(location=2)in vec3 cell; /* column, row, height */
uniform vec2 R,O,eye;uniform vec3 A,B;uniform float g,up,D,split,gone;
out vec3 vn;out float vk,vh,vr;out vec2 vp;flat out int part;
float h1(float a){return fract(sin(a*12.9898)*43758.5453);}
void main(){float H=cell.z,q=h1(cell.x+cell.y*171.+1.);
 H*=1.-smoothstep(0.,1.,gone*2.-.22*q-.78*clamp(abs(O.x+(cell.x+.5)*g-split)/(R.x*.5),0.,1.)); /* they sink one after the other, from the middle to the sides */
 if(H<.012){gl_Position=vec4(3.,3.,3.,1.);return;}
 vec2 b=O+(cell.xy+.5)*g;vec3 w=b.x<split?A:B;float sz=smoothstep(.0,.3,H),z=(p.w*H*up+p.z*g*sz)*w.z;
 vec2 s=w.xy+b*w.z+p.xy*g*sz*w.z;float k=D/(D-z);vec2 t=eye+(s-eye)*k;
 vn=n;vk=p.w;vh=H;vr=q;vp=w.xy+b*w.z;part=p.w>.99&&p.z>-.2?1:0;gl_Position=vec4(t.x/R.x*2.-1.,1.-t.y/R.y*2.,-z/900.,1.);}`

export const PIN_STEEL = `#version 300 es
precision highp float;precision highp int;
in vec3 vn;in float vk,vh,vr;in vec2 vp;flat in int part;out vec4 o;uniform vec3 L;uniform vec2 eye;uniform float D,paper;
float box(vec2 p,vec2 c,vec2 s,float e){vec2 q=smoothstep(-e,e,s-abs(p-c));return q.x*q.y;}
/* what a small steel dome sees in the studio of the card: a large soft lamp at the upper left, a strip at the right, a dark room */
float room(vec3 r){vec2 a=vec2(atan(r.x,r.z),asin(clamp(-r.y,-1.,1.)));float c=.05+.16*smoothstep(-1.,1.,a.y);c+=.80*box(a,vec2(-.03,.10),vec2(.84,.64),.34);c+=.95*box(a,vec2(-.85,.75),vec2(.62,.5),.3);c+=.5*box(a,vec2(1.35,.1),vec2(.16,1.),.14);return c;}
void main(){vec3 n=normalize(vn),v=normalize(vec3(eye-vp,D)),l=vec3(L.xy-vp,L.z);float far=length(l);l/=far;float at=mix(.95,1.08,clamp(pow(L.z/far,1.1)*1.15,0.,1.));
 at=mix(at,1.,paper);v=normalize(mix(v,vec3(0.,0.,1.),paper));l=normalize(mix(l,vec3(-.4,-.5,.77),paper)); /* on the light page both words get the same light */
 vec3 c;if(part==1){n=normalize(n+vec3(vr-.5,fract(vr*7.3)-.5,0.)*.10);vec3 h=normalize(l+v);float sp=pow(max(dot(n,h),0.),42.);
  {float e=room(reflect(-v,n));c=vec3(.985,.99,1.)*(e*.92+.5*sp);c=mix(c,vec3(.97,.985,1.)*(pow(e,1.7)*.50+.55*sp),paper);}
  c*=at;}
 else{float e=.16+.62*pow(max(0.,dot(n.xy,normalize(vec2(-.62,-.78)))),1.6)+.46*pow(max(0.,dot(n.xy,normalize(vec2(.86,-.5)))),5.)+.22*pow(max(0.,dot(n.xy,normalize(vec2(.3,.95)))),3.);float deep=clamp(vk*vh,0.,1.);c=vec3(.97,.985,1.)*e*mix(.04,1.,pow(deep,1.35))*at;}
 o=vec4(min(c,1.),1.);}`

/** The cloth or the paper under the pins: dark between them, and a soft shadow beside them. */
export const FLOOR_SHAPE = `#version 300 es
precision highp float;precision highp int;uniform vec2 R,O;uniform vec3 A,B;uniform vec2 grid;uniform float g,split;uniform int which;out vec2 c;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);float m=${BORDER}.,a=which==0?-m:(split-O.x)/g,b=which==0?(split-O.x)/g:grid.x+m;c=vec2(mix(a,b,q.x),mix(-m,grid.y+m,q.y));vec3 w=which==0?A:B;vec2 s=w.xy+(O+c*g)*w.z;gl_Position=vec4(s.x/R.x*2.-1.,1.-s.y/R.y*2.,0.,1.);}`

export const FLOOR_SHADOW = `#version 300 es
precision highp float;in vec2 c;out vec4 o;uniform sampler2D hm;uniform vec2 grid;uniform float gone,paper,g,split;uniform vec2 O,R;
vec3 at(vec2 p){return texture(hm,(p+${BORDER}.)/(grid+2.*${BORDER}.)).rgb;}
void main(){float a=max(at(c).r*.86,max(at(c-vec2(.7,1.1)).g*.62,at(c-vec2(2.2,3.4)).b*.46));float q=1.-smoothstep(0.,.9,gone*2.-.05-.78*clamp(abs(O.x+c.x*g-split)/(R.x*.5),0.,1.));o=vec4(0.,0.,0.,a*q*mix(.9,.78,paper));}`
