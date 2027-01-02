/**
 * The suit, drawn by the graphics card. Every number is part of the approved look (A11) and comes unchanged from the preview.
 */
const HEAD = `#version 300 es
precision highp float;out vec4 o;uniform vec2 R;uniform float K;uniform vec3 L;uniform vec4 C;uniform vec4 S;uniform vec4 W[6];uniform sampler2D Z;uniform float port,X;
/* R window in px, K pixels per px, L lamp (x,y,height), C card (x,y,w,h), S strap (width, 1, x and y of its end), W ripples (x,y,age,strength) */
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
/* slope of the ripples */
vec2 ripple(vec2 p){vec2 s=vec2(0.);for(int i=0;i<6;i++){vec4 w=W[i];if(w.w<=0.)continue;vec2 v=p-w.xy;float d=length(v)+1e-3,x=d-w.z*620.,g=exp(-x*x/9025.);s+=v/d*w.w*exp(-w.z*2.1)*g*(.028*cos(x*.028)-x/4512.5*sin(x*.028));}return s;}
/* what was calculated once: Z, kept in 0 to 1 */
vec4 kept(vec2 p){return texture(Z,vec2((p.x-X)/R.x,1.-p.y/R.y));}
vec3 out_(vec3 c,vec2 p){return c+(h1(p)-.5)/170.;}
`

/** The folds and the lapel. They never change, so they are calculated once and kept as a picture. */
export const SUIT_KEPT = `${HEAD}float poly(vec2 p,vec2 v[9]){float d=dot(p-v[0],p-v[0]),s=1.;for(int i=0,j=8;i<9;j=i,i++){vec2 e=v[j]-v[i],w=p-v[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);d=min(d,dot(b,b));bvec3 c=bvec3(p.y>=v[i].y,p.y<v[j].y,e.x*w.y>e.y*w.x);if(all(c)||all(not(c)))s=-s;}return s*sqrt(d);}
float vd,vw;
/* a plain notch lapel, almost straight, as on an ordinary business suit */
float lapel(vec2 q){vec2 v[9];v[0]=vec2(vw*1.260,vd*-0.260);v[1]=vec2(vw*-0.020,vd*1.000);v[2]=vec2(vw*0.500,vd*0.822);v[3]=vec2(vw*0.950,vd*0.640);v[4]=vec2(vw*1.360,vd*0.452);v[5]=vec2(vw*1.660,vd*0.300);v[6]=vec2(vw*1.300,vd*0.215);v[7]=vec2(vw*1.540,vd*0.130);v[8]=vec2(vw*1.600,vd*-0.260);return poly(q,v);}
float drape(vec2 q){vec2 b=vec2(0.,1.02);float a=atan(q.x,b.y-q.y),r=length(q-b),n=fbm(q*vec2(1.6,1.1)+3.);
 float f=pow(.5+.5*sin(a*6.5+n*4.6),2.2)*smoothstep(.1,.75,r)*.8;f+=fbm(q*vec2(3.4,.9)+vec2(n*1.4,4.))*1.1;f+=.34*sin(q.x*7.+n*6.)*smoothstep(.25,1.,abs(q.x));return f*34.;}
void main(){vec2 p=vec2(gl_FragCoord.x,R.y*K-gl_FragCoord.y)/K,q=(p-vec2(C.x,0.))/R.y;vw=port>.5?.155:0.1720;vd=port>.5?max(.2,(C.y-C.w*.5)/R.y+.02):.35;float h=drape(q);o=vec4(clamp(vec2(dFdx(h),-dFdy(h))*K*.4+.5,0.,1.),clamp(lapel(vec2(abs(q.x),q.y))*R.y/96.+.5,0.,1.),fbm(q*vec2(9.,3.)+2.)*.5+.5*vn(q*vec2(22.,5.)));}`

/** The cloth in the light of the lamp. */
export const SUIT_LIGHT = `${HEAD}float vd,vw;
void main(){vec2 p=vec2(gl_FragCoord.x,R.y*K-gl_FragCoord.y)/K,q=(p-vec2(C.x,0.))/R.y;vw=port>.5?.155:0.1720;vd=port>.5?max(.2,(C.y-C.w*.5)/R.y+.02):.35;
 float s=sign(q.x+1e-5);vec2 a=vec2(abs(q.x),q.y);vec4 z=kept(p);vec3 N=normalize(vec3(-((z.xy-.5)*2.5+ripple(p)*13.)*1.25,1.));
 float la=(z.z-.5)*96./R.y,inV=q.y-vd*(1.-a.x/vw);bool shirt=inV<0.&&a.x<vw;bool lap=la<0.&&!shirt;
 vec3 l=vec3(L.xy-p,L.z);float D=length(l);l/=D;float at=pow(L.z/D,1.15)*1.25;
 vec3 c;
 if(shirt){ /* cotton: soft folds, a collar, and the shade of the jacket and of the strap */
  float f=z.w;float dl=dot(normalize(vec3((f-.5)*.5,-.08,1.)),l);float edge=-inV*R.y*vw/length(vec2(vw,vd));
  float k=.30+.62*max(dl,0.)*at;k*=mix(.42,1.,smoothstep(0.,46.,edge));k*=mix(.5,1.,smoothstep(0.,30.,abs(p.x-S.z-9.)-S.x*.5));
  vec2 cl=a-vec2(vw*.42,vd*.12);float co=max(dot(cl,normalize(vec2(-1.,-.62)))-.0,dot(a-vec2(vw*.5,vd*.44),normalize(vec2(.55,1.))));co=max(co,-1.);float cd=max(dot(a-vec2(vw*.1,0.),normalize(vec2(-1.,.32))),dot(a-vec2(vw*.44,vd*.42),normalize(vec2(.42,1.))));
  k*=1.-.34*smoothstep(.02,.0,cd)*step(0.,cd);k*=1.+.05*step(cd,0.);k-=.05*smoothstep(1.6/R.y,0.,abs(cd+5./R.y))*step(cd,0.);
  k+=(vn(p*1.7)-.5)*.018;c=vec3(.96,.955,.935)*k*(port>.5?.15:.80); /* phones: the name stands on the shirt, so the shirt is dark there */
 }else{ /* wool: a herringbone weave that answers the light, turned on the lapels */
  vec2 g=lap?mat2(.81,-.585,.585,.81)*vec2(p.x*s,p.y):p;float col=floor(g.x/9.),zz=mod(col,2.)*2.-1.,y=g.y+zz*g.x*1.0,tw=sin(y*6.2832/4.6),wf=smoothstep(.55,1.,K)*.9+.1;
  vec2 th=normalize(vec2(1.,-zz));if(lap)th=mat2(.81,.585,-.585,.81)*th*vec2(s,1.);
  if(lap){float roll=smoothstep(.05,0.,-inV*0.+dot(a-vec2(0.,vd),normalize(vec2(vd,vw))));N=normalize(N*vec3(.55,.55,1.)+vec3(-s*roll*.55,-roll*.2,0.)+vec3(s*.1,-.03,0.));}
  float nl=max(dot(N,l),0.),an=1.-abs(dot(l.xy/(length(l.xy)+.2),th))*.62;vec3 H=normalize(l+vec3(0.,0.,1.));float sh=pow(max(dot(N,H),0.),9.);
  float ct=lap?.62:1.;float k=.016+.085*pow(nl,1.5)*at*(1.+tw*.36*wf*an*ct)+.14*sh*at*an*(.78+.28*tw*wf*ct);
  /* the edge of the lapel: a lit rim, and its shadow on the jacket */
  vec2 of=-l.xy*7./R.y;float ls=(kept(p-of*R.y).z-.5)*96./R.y;if(!lap)k*=mix(.28,1.,smoothstep(-2./R.y,15./R.y,ls));
  float rim=smoothstep(2.4/R.y,0.,abs(la+1.6/R.y));if(lap)k+=rim*.11*at*(.4+.6*max(0.,dot(normalize(l.xy+1e-4),vec2(s*.7,.5))));k-=.012*smoothstep(1.4/R.y,0.,abs(la+9./R.y))*float(lap);
  float fr=abs(q.x-.006-.01*(q.y-vd));if(q.y>vd)k*=1.-.62*smoothstep(5./R.y,0.,fr)*step(q.x,.006+.01*(q.y-vd))-.0;if(q.y>vd)k+=.05*at*smoothstep(1.6/R.y,0.,abs(fr-1.6/R.y))*step(.006+.01*(q.y-vd),q.x);
  c=vec3(.98,.985,1.03)*k;}
 o=vec4(out_(pow(max(c,0.),vec3(.92)),p),1.);}`

export const WHOLE_WINDOW = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`
