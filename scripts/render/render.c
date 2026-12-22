// The ray tracer that made the demo photos. Every picture is drawn by code.
//   ./render <scene> <frame> <samples> [width] [height] > photo.ppm
// Scenes: 0 stairs, 1 low-water, 2 ridge, 3 table, 4 arcade, 5 orchard. Frames count from 0.
// Scenes 0 to 4 are black and white, 3 by 2. Orchard is in color and has its own shapes (see orchard.h).
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
typedef struct{double x,y,z;}V;
static V v(double x,double y,double z){V a={x,y,z};return a;}
static V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);}
static V mul(V a,double k){return v(a.x*k,a.y*k,a.z*k);} static double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V cross(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);} static V norm(V a){return mul(a,1/sqrt(dot(a,a)));}
static double mn(double a,double b){return a<b?a:b;} static double mx(double a,double b){return a>b?a:b;}
static double cl(double a,double l,double h){return a<l?l:a>h?h:a;} static double ss(double a,double b,double x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static double mixd(double a,double b,double t){return a+(b-a)*t;}
static double smin(double a,double b,double k){double h=mx(k-fabs(a-b),0)/k;return mn(a,b)-h*h*k*.25;}
static unsigned long rs=88172645463325252UL; static double rnd(){rs^=rs<<13;rs^=rs>>7;rs^=rs<<17;return (rs>>11)*(1.0/9007199254740992.0);}
static double h3(int x,int y,int z){unsigned n=x*374761393u+y*668265263u+z*2147483647u*7u+z*974634533u;n=(n^(n>>13))*1274126177u;n^=n>>16;return (n&0xffffff)/16777215.0;}
static double noise(double x,double y,double z){int i=floor(x),j=floor(y),k=floor(z);double f=x-i,g=y-j,h=z-k;f=f*f*(3-2*f);g=g*g*(3-2*g);h=h*h*(3-2*h);
 double a=mixd(mixd(h3(i,j,k),h3(i+1,j,k),f),mixd(h3(i,j+1,k),h3(i+1,j+1,k),f),g),b=mixd(mixd(h3(i,j,k+1),h3(i+1,j,k+1),f),mixd(h3(i,j+1,k+1),h3(i+1,j+1,k+1),f),g);return mixd(a,b,h);}
static double fbm(double x,double y,double z,int o){double s=0,a=.5;for(int i=0;i<o;i++){s+=a*noise(x,y,z);x=x*2.03+3.1;y=y*2.03+1.7;z=z*2.03+5.3;a*=.5;}return s;}
static double box(V p,V b){V q=v(fabs(p.x)-b.x,fabs(p.y)-b.y,fabs(p.z)-b.z);double o=sqrt(pow(mx(q.x,0),2)+pow(mx(q.y,0),2)+pow(mx(q.z,0),2));return o+mn(mx(q.x,mx(q.y,q.z)),0);}
static double cyl(V p,double r,double h){double a=sqrt(p.x*p.x+p.z*p.z)-r,b=fabs(p.y)-h;return mn(mx(a,b),0)+sqrt(pow(mx(a,0),2)+pow(mx(b,0),2));}
static int S,F; static int mat;
#define U(d,m) {double _d=(d);if(_d<D){D=_d;mat=(m);}}
static double spiral(V p){double D=1e9,H=3.1,r=sqrt(p.x*p.x+p.z*p.z),a=atan2(p.z,p.x)/(2*M_PI);if(a<0)a+=1;int N=22;double ri=.75,ro=2.25;
 int i0=floor(a*N);double k0=floor(p.y/H-a+.5);
 for(int i=i0-1;i<=i0+1;i++)for(int k=k0-1;k<=k0+1;k++){double c=(i+.5)/N,y=(k+c)*H,t=c*2*M_PI;double u=p.x*cos(t)+p.z*sin(t),w=-p.x*sin(t)+p.z*cos(t);U(box(v(u-(ri+ro)/2,p.y-y,w),v((ro-ri)/2,.085,.06+.135*u))-.004,1);}
 for(int k=k0-1;k<=k0+1;k++){double y=(k+a)*H;U(mx(fabs(r-ri)-.018,fabs(p.y-y-.42)-.5)*.62,2);}
 double wall=2.32-r;double wa=fmod(a*6+100,1)-.5,wy=fmod(p.y+100,H)-H/2;double win=mx(fabs(wa)*r*1.05-.42,fabs(wy)-.8);U(mx(wall,-win)*.8,3);return D;}
static double pil(V p){double D=1e9;for(int i=0;i<13;i++){double a=h3(i,F,3),b=h3(i,F,7),c=h3(i,F,11);double x,z;if(F%2==0){x=-1.7+i*.36+.05*a;z=1.2+i*1.15;if(i%2)x+=.42;}else{x=(i%5-2)*1.05+a*.5;z=2.2+(i/5)*2.1+b*.9;}
  double h=.35+.75*c;V q=sub(p,v(x+(p.y)*(a-.5)*.13,0,z));U(cyl(q,.05+.035*b,h*1.15)-.01,1);}return D;}
static double table(V p){double D=1e9;U(p.y,1);U(3.2-p.z,2);
 int n=F;if(n!=2){V q=sub(p,v(-.55,0,.55));double r=sqrt(q.x*q.x+q.z*q.z);double b=smin(cyl(sub(q,v(0,.55,0)),.24,.5)-.05,cyl(sub(q,v(0,1.35,0)),.075,.35)-.02,.35);U(b*.8,3);(void)r;}
 int eggs=n==1?5:n==2?7:n==4?1:3;for(int i=0;i<eggs;i++){double x=.15+.36*i-(n==2?1.1:0)+.12*h3(i,n,1),z=-.25+.42*h3(i,n,2)-(i%2)*.12;V q=sub(p,v(x,.15,z));{double far=sqrt(dot(q,q))-.24;if(far>.08){U(far,4);continue;}}double an=h3(i,n,5)*3;double X=q.x*cos(an)-q.z*sin(an),Z=q.x*sin(an)+q.z*cos(an);double e=(sqrt(X*X/(.2*.2*(1+X*.9))+q.y*q.y/(.15*.15)+Z*Z/(.15*.15))-1)*.13;U(e*.8,4);}
 if(n==0||n==3||n==5||n==4){V q=sub(p,v(n==4?.55:1.05,.42,.75));double r=sqrt(dot(q,q));double b=mx(fabs(r-.42)-.018,q.y-.02);U(b*.9,5);U(cyl(sub(q,v(0,-.41,0)),.17,.02)-.008,5);}
 return D;}
static double arcade(V p){double D=1e9;U(p.y,1);U(box(sub(p,v(0,3.7,10)),v(2.05,.15,30)),2);U(1.75-p.x,3);U(mx(fabs(p.x+1.75)-.26,3.0-p.y)<0?0:sqrt(pow(mx(fabs(p.x+1.75)-.26,0),2)+pow(mx(3.0-p.y,0),2)),4);
 double z=p.z-2.3*floor(p.z/2.3+.5);double a=mx(fabs(z)-.72,p.y-2.1);a=mn(a,sqrt(z*z+pow(p.y-2.1,2))-.72);a=mx(a,-p.y-.1);double w=fabs(p.x+1.75)-.26;U(mx(w,-a),4);
 double z2=p.z+1.15-2.3*floor((p.z+1.15)/2.3+.5);(void)z2;U(box(v(p.x+1.75,p.y-2.1,z2),v(.33,.055,.47)),4);U(box(v(p.x+1.75,p.y-.1,z2),v(.33,.1,.47)),4);
 if(F==3||F==5){U(cyl(sub(p,v(.7,.24,3.2)),.2,.24)-.01,5);U(cyl(sub(p,v(.7,.5,3.2)),.25,.02)-.01,5);}
 U(24-p.z,3);return D;}
static double stairs(V p){double D=1e9;double s=.34,h=.19;int i0=floor(p.z/s+.5);i0=cl(i0,0,16);for(int i=i0-1;i<=i0+1;i++){if(i<0||i>16)continue;U(box(sub(p,v(0,i*h-2+.0,i*s)),v(3.2,2,s/2))-.006,1);}
 U(p.y+.19,1);U(box(sub(p,v(-2.4,2,2.6)),v(.16,6,1.2)),2);U(box(sub(p,v(1.9,3,6.6)),v(1.6,6,.2)),2);U(box(sub(p,v(-1.2,4.1,4.2)),v(3,.14,.9)),2);U(cyl(sub(p,v(1.25,2,3.4)),.17,6),3);
 {double k=(p.y-.9-p.z*h/s);U(mx(fabs(p.x-.35)-.02,fabs(k)-.02)*.7,4);}return D;}
static double map(V p){switch(S){case 0:return F<4?spiral(p):stairs(p);case 1:return pil(p);case 3:return table(p);default:return arcade(p);}}
static V nrm(V p){double e=.0008;int m=mat;double d=map(p);V n=v(map(v(p.x+e,p.y,p.z))-d,map(v(p.x,p.y+e,p.z))-d,map(v(p.x,p.y,p.z+e))-d);mat=m;return norm(n);}
static double march(V o,V d,double tm,int st){double t=.01;for(int i=0;i<st;i++){double h=map(add(o,mul(d,t)));if(h<.0006*(1+t))return t;t+=h*.9;if(t>tm)return -1;}return t<tm?t:-1;}
static double ao(V p,V n){double s=0,w=1;for(int i=1;i<=5;i++){double h=.07*i*i*.5+.02;s+=w*mx(0,h-map(add(p,mul(n,h))));w*=.6;}return cl(1-1.5*s,0,1);}
static double sky(V d){double y=d.y;if(S==1){double b=mixd(.86,.4,ss(0,.55,y+.1*(fbm(d.x*2+F,y*5,2,4)-.5)));return b;}return 1.15;}
static double tex(V p,V n,int m){double g=fbm(p.x*3,p.y*3,p.z*3,5),f=noise(p.x*60,p.y*60,p.z*60);double b=.62+.42*(g-.5)+.1*(f-.5);
 if(S==0){if(m==2)return .16;if(m==4)return .06;if(m==3&&F<4)return .72*b+.2;return b*.95;}
 if(S==1)return .1+.1*g;
 if(S==3){if(m==1){double w=fbm(p.x*1.2,3,p.z*14,4);return .3+.28*w;}if(m==2)return .36+.1*g;if(m==3)return .1;if(m==4)return .9;return .55;}
 if(m==1){double tx=fmod(p.x+50,.6),tz=fmod(p.z+50,.6);double j=(tx<.012||tz<.012)?.55:1;return j*(b*.85);}return b*1.08;}
static double shade(V o,V d,int dep);
static double sea(V o,V d,int dep){if(d.y>-1e-4)return -1;double t=-o.y/d.y;V p=add(o,mul(d,t));double wx=.02*(fbm(p.x*1.3+F,p.z*.5,1,3)-.45);V n=norm(v(wx,1,wx*.7));V r=sub(d,mul(n,2*dot(d,n)));r.y=fabs(r.y);double f=.25+.75*pow(1-fabs(d.y),3);double c=dep?shade(add(p,mul(n,.002)),r,dep-1):sky(r);double mist=.72+.24*fbm(p.x*.8,p.z*.35,F,4);double v0=mixd(mist*.62,c*.95,f*.62);double foam=0;double m=map(v(p.x,0,p.z));foam=ss(.34,0,m)*.28;v0+=foam;return mixd(v0,.84,1-exp(-t*.045));}
static V SUN;static double SOFT;
static double shade(V o,V d,int dep){double T=60;double t=march(o,d,T,S==0?340:260);int m=mat;
 if(S==1){double ts=d.y<-1e-4?-o.y/d.y:-1;if(ts>0&&(t<0||ts<t))return sea(o,d,dep);}
 if(t<0)return sky(d);V p=add(o,mul(d,t));V n=nrm(p);double a=ao(p,n);double al=tex(p,n,m);
 V l=norm(add(SUN,mul(v(rnd()-.5,rnd()-.5,rnd()-.5),SOFT)));double df=mx(dot(n,l),0),sh=0;if(df>0){sh=march(add(p,mul(n,.004)),l,30,200)<0?1:0;}
 if(S==3&&sh>0){ // window panes
  double k=(-3-p.x)/l.x;V w=add(p,mul(l,k));double u=w.z*.95+.35,q=w.y-1.9;double fr=mx(fabs(u)-1.15,fabs(q)-1.45);double bars=mn(fabs(u),mn(fabs(q-.48),fabs(q+.48)));sh*=ss(.05,-.03,fr)*ss(.035,.075,bars);}
 double amb=S==1?.55:S==3?.085:S==4?.2:(F<4?.26:.24);double up=.6+.4*n.y;double c=al*(amb*up*a+(S==1?.25:S==3?1.35:1.3)*df*sh);
 if(S==0&&F==3)c+=al*.5*a*(.35+.65*mx(0,-n.y))*(m==1?1:.5)*ss(-4,16,p.y+3);if(S==0&&F<3)c+=al*.55*a*ss(-3,6,p.y)*(.5+.5*n.y);
 if(S==4)c+=al*.24*a*mx(0,-n.x*(p.x>0?1:-1))*ss(3.6,0,p.y);
 if(S==3&&(m==3||m==5||m==4)){V h=norm(sub(l,d));c+=(m==3?.7:.12)*pow(mx(dot(n,h),0),m==3?90:24)*sh;if(m==3)c+=.1*pow(1-fabs(dot(n,d)),3);}
 double fog=S==1?.045:S==4?.012:0;c=mixd(c,S==1?.84:.75,1-exp(-t*fog));return c;}
static double ridge(double u,double w){ // layered hills, no 3D needed
 double sx=.2+.6*h3(F,1,1),sy=.70+.1*h3(F,2,1);double y=1-w;double c=mixd(.93,.5,ss(.35,1.05,y));c+=.12*exp(-40*(pow((u-sx)*1.5,2)+pow(y-sy,2)));c+=.1*(fbm(u*3+F*9,y*9,F,5)-.5);
 int L=6+F%2;for(int i=0;i<L;i++){double k=(double)i/(L-1);double base=.66-.6*pow(k,.85)+.05*(h3(i,F,9)-.5);double am=(.12+.26*k*(.6+.7*h3(i,F,2)))*(F==3?1.7:F==1?.65:1);double e=base+am*(fbm(u*(1.3+1.5*k)+i*7.7+F*13,i*3.1,F,7)-.5)*1.5;
  if(i==L-1&&F%3!=1){double q=u*95;double tr=h3((int)floor(q),F,4);double pk=1-2*fabs(q-floor(q)-.5);e+=.035*tr*pk*pk+.012*noise(u*300,1,F);}
  if(y<e){double dp=e-y;double tone=mixd(.8,.045,pow(k,.8));double mist=ss(0,.3,dp)*(1-k*.75);c=mixd(tone+.05*(fbm(u*22,y*30,i,4)-.5)*(k+.3),.86,mist*.85);}}
 return c;}
// Film grain is as coarse as in a photo 1,200 pixels wide, whatever the size of the output.
static double grain(int x,int y,double scale){double gx=x/scale,gy=y/scale;int i=floor(gx),j=floor(gy);double f=gx-i,h=gy-j,s=0;
 for(int b=0;b<2;b++)for(int a=0;a<2;a++)s+=(a?f:1-f)*(b?h:1-h)*(h3(i+a,j+b,S*97+F*13+1)+h3(i+a,j+b,S*97+F*13+2)+h3(i+a,j+b,S*97+F*13+3)-1.5);return s*.6;}
#include "orchard.h"
int main(int c,char**a){if(c<4){fprintf(stderr,"render <scene> <frame> <samples> [width] [height]\n");return 1;}
 S=atoi(a[1]);F=atoi(a[2]);int AA=atoi(a[3]),W=c>4?atoi(a[4]):1200,H=c>5?atoi(a[5]):W*2/3;if(S==5)return orchard(W,H,AA);
 rs+=S*7919+F*104729;for(int i=0;i<20;i++)rnd();
 V o,ta;double fov=1.1,roll=0;SUN=norm(v(-.5,.8,-.4));SOFT=.05;
 if(S==0){if(F<4){double as[4]={0,1.9,3.6,5.1};double r=F==1?.45:F==2?.2:.05;o=v(r*cos(as[F]),F==3?-1.2:7.6,r*sin(as[F]));ta=v(F==1?-.5:.12,F==3?6:0,F==2?.6:.1);fov=F==0?.86:F==1?1.1:F==2?.72:.8;roll=as[F];SUN=norm(v(.55,.75,.3));SOFT=.12;}else{o=F==4?v(.9,1.15,-2.7):v(-1.7,1.9,-1.6);ta=F==4?v(-.35,1.75,3.5):v(.9,1.35,3.6);fov=1.25;SUN=norm(F==4?v(.72,.62,-.42):v(-.62,.75,-.35));}}
 else if(S==1){o=v(F%2?0:-.55,.55+.45*h3(F,3,3),-2.1);ta=v(F%2?.2:.35,F%3==0?.42:.2,4);fov=F%2?1.35:1.6;SOFT=.6;}
 else if(S==3){double an=(F-2.5)*.16;o=v(.25+3*sin(an),F==2?2.7:.95+.12*F,-3.1);ta=v(.2,F==2?.05:.5,.3);fov=F==1?2.3:F==4?2.1:1.75;SUN=norm(v(-1,.62+.05*F,-.28));SOFT=.035;}
 else {o=v(F==1?1.2:F==4?-.75:.35,F==2?.55:1.55,F*-.7);ta=v(F==1?-1.1:F==4?.7:-.12,F==2?1.75:1.4,F==1?4:8);fov=F==3?1.7:F==1?1.05:1.25;SUN=norm(v(-1,.95-.09*F,.18-.14*F));SOFT=.02;}
 V f=norm(sub(ta,o)),up=v(sin(roll)*(S==0&&F<4),S==0&&F<4?0:1,cos(roll)*(S==0&&F<4));V r=norm(cross(up,f));V q=cross(f,r);
 float*im=malloc(W*H*sizeof(float));
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){double s=0;for(int j=0;j<AA;j++)for(int i=0;i<AA;i++){double px=(x+(i+rnd())/AA)/W,py=(y+(j+rnd())/AA)/H;double u=(px-.5)*1.5,w=.5-py;double C;if(S==2)C=ridge(px,py);else C=shade(o,norm(add(add(mul(f,fov),mul(r,u)),mul(q,w))),1);s+=mn(C,1.6);}im[y*W+x]=s/(AA*AA);}
 printf("P5\n%d %d\n255\n",W,H);
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){double C=im[y*W+x];double dx=(x-W/2.)/W,dy=(y-H/2.)/H;C*=1-.55*(dx*dx+dy*dy);C=1-exp(-C*1.75);C=pow(C,.86);C=ss(-.03,1.02,C)*.6+C*.4;double g=grain(x,y,W/1200.)*.05*(1-fabs(C-.45));C=cl(C+g,.025,.965);putchar((int)(C*255+.5));}
 return 0;}
