// The physics: 58 balls, air drag, jet, turbulence, collisions. SI units, 1 ms steps.
function Engine(){
 const N=58,R=.02,H=.24,M=8,PL=[];
 {const c=Math.cos(Math.PI/8),rb=.07*c,Rm=.25*c,b=.03;for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4,cx=Math.cos(a),cz=Math.sin(a),dx=Rm-rb,dy=H-b,L=Math.hypot(dx,dy),nr=dy/L,ny=dx/L,D=nr*rb+ny*H;PL.push([nr*cx,-ny,nr*cz,D],[cx,0,cz,Rm],[nr*cx,ny,nr*cz,D])}PL.push([0,-1,0,H],[0,1,0,H])}
 const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const LOCK=[1219,-521,-1346,-873,279,98,-760,51,636,1061,-211,-1867,1244,1095,-1160,1034,374,445,1478,-1503,-458,477,1828,-560,-994,-1705,-1855,-920,-764,-1904,-113,-991,-124,1248,-1085,949,1861,1922,-1592,1201,1060,641,-1624,-13,1809,-1516,898,185,-1613,-241,-537,-482,1470,265,-123,1958,1530,-525]; // weights of the machine that matched Aug 11, 2024, in 0.0001 g from 2.8 g
 return class Sim{
  constructor(c){const r=rng(c.seed),rw=rng(c.set*99991),F=()=>new Float64Array(N);Object.assign(this,{c,x:F(),y:F(),z:F(),vx:F(),vy:F(),vz:F(),m:F(),k:F(),live:new Uint8Array(N).fill(1),out:[],t:0,open:c.mix,n:0});
   const rho=c.hpa*100/(287.05*297);this.V=Math.sqrt(2*c.dp/rho);const g=2*R+.0015;let n=0,yy=-H+R+.002;
   while(n<N){let ap=(.07+(yy-R+H)/(H-.03)*.18)*Math.cos(Math.PI/8)-R*1.25;if(ap>.205)ap=.205;const q=Math.trunc(ap/g);for(let a=-q;a<=q&&n<N;a++)for(let b=-q;b<=q&&n<N;b++){if(Math.hypot(a*g,b*g)>ap)continue;this.x[n]=a*g;this.z[n]=b*g;this.y[n]=yy;n++}yy+=g}
   for(let i=0;i<N;i++){this.x[i]+=(r()-.5)*4e-4;this.y[i]+=(r()-.5)*4e-4;this.z[i]+=(r()-.5)*4e-4;this.m[i]=.0028+c.spread*1e-3*(c.set==7?LOCK[i]/2000:2*rw()-1);this.k[i]=.5*rho*.47*Math.PI*R*R/this.m[i]}
   this.x[0]+=c.nudge||0;this.md=[];for(let j=0;j<M;j++){const a=r()*6.283185,cc=r()*2-1,q=Math.sqrt(1-cc*cc),km=12+30*r(),kx=q*Math.cos(a),kz=q*Math.sin(a),b=r()*6.283185;let e0=Math.cos(b),e1=Math.sin(b),e2=r()*2-1;const d=e0*kx+e1*cc+e2*kz;e0-=d*kx;e1-=d*cc;e2-=d*kz;const L=Math.hypot(e0,e1,e2);this.md.push([km*kx,km*cc,km*kz,e0/L,e1/L,e2/L,8+40*r(),r()*6.283185])}}
  step(){const{x,y,z,vx,vy,vz,m,k,live,c,md}=this,dt=1e-3,v=this.V*Math.min(1,this.t),tb=.35*v*Math.sqrt(2/M),op=this.t>=this.open,T=this.t+c.t0/1000;let cap=-1;
   for(let i=0;i<N;i++){if(!live[i])continue;const X=x[i],Y=y[i],Z=z[i],r=Math.sqrt(X*X+Z*Z)+1e-9,h=Y+H,w=.05+.12*h,g=Math.exp(-(r/w)*(r/w))/(1+1.6*h),ur=.22*v*Math.sin(Math.PI*Y/(2*H))*Math.min(1,r/.1);
    let ux=ur*X/r,uy=v*(g-.27*r/.25),uz=ur*Z/r;for(const q of md){const s=tb*Math.sin(q[0]*X+q[1]*Y+q[2]*Z+q[6]*T+q[7]);ux+=s*q[3];uy+=s*q[4];uz+=s*q[5]}
    if(op){const dy=H-Y,d2=X*X+dy*dy+Z*Z,d=Math.sqrt(d2)+1e-9,q=9*Math.exp(-d2/.0036);ux-=q*X/d;uy+=q*dy/d;uz-=q*Z/d}
    const a=ux-vx[i],b=uy-vy[i],e=uz-vz[i],q=k[i]*Math.sqrt(a*a+b*b+e*e);vx[i]+=dt*q*a;vy[i]+=dt*(q*b-9.81);vz[i]+=dt*q*e;x[i]+=dt*vx[i];y[i]+=dt*vy[i];z[i]+=dt*vz[i]}
   for(let i=0;i<N-1;i++){if(!live[i])continue;for(let j=i+1;j<N;j++){if(!live[j])continue;let a=x[j]-x[i],b=y[j]-y[i],e=z[j]-z[i];const d2=a*a+b*b+e*e;if(d2>=4*R*R)continue;const d=Math.sqrt(d2)+1e-12;a/=d;b/=d;e/=d;const S=m[i]+m[j],p=2*R-d,pi=p*m[j]/S,pj=p*m[i]/S;x[i]-=a*pi;y[i]-=b*pi;z[i]-=e*pi;x[j]+=a*pj;y[j]+=b*pj;z[j]+=e*pj;const vn=(vx[j]-vx[i])*a+(vy[j]-vy[i])*b+(vz[j]-vz[i])*e;if(vn<0){const J=-(1+(vn<-.05?.8:0))*vn/S,ji=J*m[j],jj=J*m[i];vx[i]-=ji*a;vy[i]-=ji*b;vz[i]-=ji*e;vx[j]+=jj*a;vy[j]+=jj*b;vz[j]+=jj*e}}}
   for(let i=0;i<N;i++){if(!live[i])continue;if(op&&cap<0&&y[i]>H-R-.012&&x[i]*x[i]+z[i]*z[i]<.0009){cap=i;continue}for(const p of PL){const q=x[i]*p[0]+y[i]*p[1]+z[i]*p[2]+R-p[3];if(q>0){x[i]-=q*p[0];y[i]-=q*p[1];z[i]-=q*p[2];const vn=vx[i]*p[0]+vy[i]*p[1]+vz[i]*p[2];if(vn>0){const J=1.7*vn;vx[i]-=J*p[0];vy[i]-=J*p[1];vz[i]-=J*p[2]}}}}
   if(cap>=0){live[cap]=0;this.out.push(cap+1);this.last={i:cap,t:this.t};this.open=this.t+1}this.t+=dt}
  get done(){return this.out.length>5||this.t>150}}
}
