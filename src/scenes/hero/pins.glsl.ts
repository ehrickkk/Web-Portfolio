/**
 * The steel pins. Every number is part of the approved look (A55) and comes unchanged from the preview. One exception:
 * a pin that comes up begins as a point (sz), not at once with a third of its size. At rest nothing is different.
 */

/** cells around the letters, for the shadow */
export const BORDER = 9

/*
 * A pin is a shaft with a flat dome. It is so small that real corners for the dome would be a waste: a phone would
 * get 80 triangles for a dot of 8 pixels, 2400 times in every picture. So only its outline is a shape of 10 or 14
 * corners, one half around the foot and the other half around the head. Dome and shaft are calculated for each pixel.
 */
export const PIN_SHAPE = `#version 300 es
precision highp float;precision highp int;
layout(location=0)in vec2 p;layout(location=1)in vec3 cell; /* a corner; column, row, height */
uniform vec2 R,O,eye;uniform vec3 A,B,L;uniform float g,up,D,split,gone,paper;
/* q: from the foot, in cells. away: from the eye to the foot. k: how far the camera moves the shoulder, the edge of the head and the dome. v, h: to the eye, and half way to the lamp */
out vec2 q;flat out vec2 away;flat out vec4 k;flat out vec2 va;flat out vec3 v,h;
float h1(float a){return fract(sin(a*12.9898)*43758.5453);}
void main(){float H=cell.z,r=h1(cell.x+cell.y*171.+1.);
 H*=1.-smoothstep(0.,1.,gone*2.-.22*r-.78*clamp(abs(O.x+(cell.x+.5)*g-split)/(R.x*.5),0.,1.)); /* they sink one after the other, from the middle to the sides */
 if(H<.012){gl_Position=vec4(3.,3.,3.,1.);return;}
 vec2 b=O+(cell.xy+.5)*g;vec3 w=b.x<split?A:B;float sz=smoothstep(.0,.3,H),S=g*sz*w.z;vec2 c=w.xy+b*w.z;away=c-eye;
 vec2 z=vec2(H*up)*w.z-vec2(.201,.17)*S,f=z/(D-z);bool head=dot(p,away)>=0.;
 vec2 t=head?c+p*S*(1.+f.y)+away*f.y:c+p*S;q=(t-c)/S;k=vec4(f/S,(1.+f.y)/(D-z.y),H);
 vec3 l=vec3(L.xy-c,L.z);float far=length(l);l/=far;float at=mix(.95,1.08,clamp(pow(L.z/far,1.1)*1.15,0.,1.));
 va=vec2(r,mix(at,1.,paper));v=normalize(mix(normalize(vec3(-away,D)),vec3(0.,0.,1.),paper));
 h=normalize(normalize(mix(l,vec3(-.4,-.5,.77),paper))+v); /* on the light page both words get the same light */
 gl_Position=vec4(t.x/R.x*2.-1.,1.-t.y/R.y*2.,head?-z.y/900.:0.,1.);}`

export const PIN_STEEL = `#version 300 es
precision highp float;precision highp int;
in vec2 q;flat in vec2 away;flat in vec4 k;flat in vec2 va;flat in vec3 v,h;out vec4 o;uniform float paper;
float box(vec2 p,vec2 c,vec2 s,float e){vec2 q=smoothstep(-e,e,s-abs(p-c));return q.x*q.y;}
/* what a small steel dome sees in the studio of the card: a large soft lamp at the upper left, a strip at the right, a dark room */
float room(vec3 r){vec2 a=vec2(atan(r.x,r.z),asin(clamp(-r.y,-1.,1.)));float c=.05+.16*smoothstep(-1.,1.,a.y);c+=.80*box(a,vec2(-.03,.10),vec2(.84,.64),.34);c+=.95*box(a,vec2(-.85,.75),vec2(.62,.5),.3);c+=.5*box(a,vec2(1.35,.1),vec2(.16,1.),.14);return c;}
/* the dome: height over its edge, and its slope, from the middle to the edge */
vec3 dome(float r){return r<.36?mix(vec3(.17,0.,1.),vec3(.152,.24,.97),r/.36):r<.44?mix(vec3(.152,.24,.97),vec3(.1,.56,.83),(r-.36)/.08):mix(vec3(.1,.56,.83),vec3(0.,.9,.44),min(1.,(r-.44)/.03));}
void main(){float u=dFdx(q.x);vec2 s=away*k.x,d=q-away*k.y;float ss=dot(s,s),b=dot(q,s),t=ss>1e-6?(b+sqrt(max(0.,b*b-ss*(dot(q,q)-.2209))))/ss:1.;vec3 c;
 if(t>=1.||dot(d,d)<.2209){ /* the dome. Its middle is higher than its edge, so the camera moves it a little more. u: size of a pixel, a pixel on the edge is not darker than the steel in it */
  vec2 e=away*k.z;vec2 m=d-e*dome(length(d)).x;m=d-e*dome(length(m)).x;float r=length(m);vec3 a=dome(min(r,max(.42,.47-1.05*u*u)));vec3 n=normalize(vec3(m/max(r,1e-4)*a.y,a.z));
  n=normalize(n+vec3(va.x-.5,fract(va.x*7.3)-.5,0.)*.10);float sp=pow(max(dot(n,h),0.),42.),f=room(reflect(-v,n));c=vec3(.985,.99,1.)*(f*.92+.5*sp);c=mix(c,vec3(.97,.985,1.)*(pow(f,1.7)*.50+.55*sp),paper);
  c*=va.y;}
 else{t=max(t,0.);vec2 n=normalize(q-s*t);float e=.16+.62*pow(max(0.,dot(n,normalize(vec2(-.62,-.78)))),1.6)+.46*pow(max(0.,dot(n,normalize(vec2(.86,-.5)))),5.)+.22*pow(max(0.,dot(n,normalize(vec2(.3,.95)))),3.);c=vec3(.97,.985,1.)*e*mix(.04,1.,pow(min(1.,t*k.w),1.35))*va.y;}
 o=vec4(min(c,1.),1.);}`

/** The cloth or the paper under the pins: dark between them, and a soft shadow beside them. */
export const FLOOR_SHAPE = `#version 300 es
precision highp float;precision highp int;uniform vec2 R,O;uniform vec3 A,B;uniform vec2 grid;uniform float g,split;uniform int which;out vec2 c;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);float m=${BORDER}.,a=which==0?-m:(split-O.x)/g,b=which==0?(split-O.x)/g:grid.x+m;c=vec2(mix(a,b,q.x),mix(-m,grid.y+m,q.y));vec3 w=which==0?A:B;vec2 s=w.xy+(O+c*g)*w.z;gl_Position=vec4(s.x/R.x*2.-1.,1.-s.y/R.y*2.,0.,1.);}`

export const FLOOR_SHADOW = `#version 300 es
precision highp float;in vec2 c;out vec4 o;uniform sampler2D hm;uniform vec2 grid;uniform float gone,paper,g,split;uniform vec2 O,R;
vec3 at(vec2 p){return texture(hm,(p+${BORDER}.)/(grid+2.*${BORDER}.)).rgb;}
void main(){float a=max(at(c).r*.86,max(at(c-vec2(.7,1.1)).g*.62,at(c-vec2(2.2,3.4)).b*.46));float q=1.-smoothstep(0.,.9,gone*2.-.05-.78*clamp(abs(O.x+c.x*g-split)/(R.x*.5),0.,1.));o=vec4(0.,0.,0.,a*q*mix(.9,.78,paper));}`
