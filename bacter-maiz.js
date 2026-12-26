'use strict';
// Unit-height botanical illustrations. No dimensions in this file are observations.
(()=>{
 const shoulder=.72,tipWidth=.56;
 const profile=y=>1.12-(1.12-tipWidth)*Math.max(0,Math.min(1,(y-.48)/(shoulder-.48)));
 function mesh(T,stage,m,level){
  const V=T.Vector3,C=T.Color,close=level===2,fine=level>0;
  const coords=[],colors=[],uvs=[],indices=[],markers={};
  const point=(a,r,y)=>new V(r*Math.cos(a),y,r*Math.sin(a));
  const bronze=new C(0xb78d45),fresh=new C(m.fill);
  const keep=(p,c,u=.5,v=0)=>{
   coords.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);uvs.push(u,v);
   return coords.length/3-1;
  };
  // Sections are perpendicular to the axis, including for horizontal branches.
  function tube(a,b,r1,r2,tone,segments=close?10:fine?5:3){
   const axis=b.clone().sub(a).normalize();
   const side=new V(0,0,1);
   if(Math.abs(axis.z)>.98)side.set(1,0,0);
   const u=side.cross(axis).normalize(),v=axis.clone().cross(u);
   const start=coords.length/3,c=new C(tone);
   for(let i=0;i<=segments;i++){
    const t=2*Math.PI*i/segments,n=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t));
    keep(a.clone().addScaledVector(n,r1),c);
    keep(b.clone().addScaledVector(n,r2),c);
    const j=start+i*2;
    if(i)indices.push(j-2,j,j-1,j-1,j,j+1);
   }
  }
  const N=m.leaves||0,adult=!!m.tassel,emerging=stage==='VE';
  const stemTop=emerging ? .44:adult ? .80:.42+Math.min(1,N/10)*.24;
  const radius=y=>(.034-.021*y)*(emerging ? .72:1);
  const stem=new C(m.stem).lerp(new C(0x9fb742),.36);
  tube(new V(),new V(0,stemTop,0),radius(0),radius(stemTop),stem);
  if(close&&N>=7){
   for(let i=0;i<10;i++)tube(point(i*2.4,.017,.04+.008*(i%3)),point(i*2.4,.09+.025*(i%4),0),.011,.003,0x988146,6);
  }
  // Close-up only: differentiated midrib and secondary longitudinal veins.
 const cross=close?[-1,-.86,-.75,-.64,-.53,-.42,-.31,-.20,-.11,-.028,0,.028,.11,.20,.31,.42,.53,.64,.75,.86,1]:[-1,0,1];
  const cubic=(a,b,c,d,t)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t*t*t;
  function blade(i,base,angle,f,young){
   const dry=!young&&i<(m.dry||0);
   const autumn=!!m.dry&&i>=m.dry&&i<m.dry+2;
   const tint=dry?bronze.clone():fresh.clone().lerp(new C(0x89b245),.04+.10*f);
   const reach=young?(emerging ? .34:.24+.14*(i%2)):(.38+.64*Math.sin(Math.PI*f))*(1-.09*Math.cos(i*2.1));
   const height=young?1-base:Math.min(1-base,.34+.045*Math.sin(i*.9));
   const endY=young?(emerging||i===N?1:.93):Math.max(.018,base+height*(1.09*f-.65)-(dry ? .15:0));
   const width=young ? .063:.061+.048*Math.sin(Math.PI*f);
   const steps=close?36:fine?10:4;
   const twist=.38*Math.cos(i*3.27);
   for(let k=0;k<=steps;k++){
    const t=k/steps;
    const y=cubic(base,base+.64*height,base+(young ? .73:.80)*height,endY,t);
    const length=cubic(.012,.15*reach,.82*reach,reach,t);
    const a=angle+t*t*twist+.065*Math.sin(t*Math.PI);
    const halfWidth=width*(.27+.73*Math.sin(Math.PI*t**.72)**.75)*(1-t**6);
    const mid=point(a,length,y);
    const side=new V(-Math.sin(a),0,Math.cos(a));
    if(close&&k===Math.round(.41*steps)&&i===Math.floor(N*.58))markers.blade=mid.clone();
    for(const u of cross){
     const asym=close?1+.065*Math.sin(12*t+1.7*i)*u+.045*Math.sin(27*t+i)*Math.abs(u):1;
     const p=mid.clone().addScaledVector(side,u*halfWidth*asym);
     const ripple=Math.sin(18*t+2*i+u)*.048*t+(close?.024*Math.sin(53*t+i)*Math.abs(u)**3:0);
     p.y+=halfWidth*(.145*Math.abs(u)+ripple*u*u+u*t*.36*Math.sin(t*5+i));
     const vein=u===0;
     const color=tint.clone().multiplyScalar(.76+.34*t+.075*Math.sin(i*1.94)+.022*Math.cos(u*27));
     if(close){
      const grain=.035*Math.sin(79*t+21*u+3*i)+.022*Math.sin(137*t-31*u);
      color.multiplyScalar(1+grain);
      if(!vein&&Math.abs(u)<.94&&Math.abs(u)>.10)color.lerp(new C(dry?0xcfa566:0x94b957),.065+.04*Math.cos(58*u+7*t));
      if(dry)color.lerp(new C(0x7b6339),.16+.13*Math.sin(18*t+u*5)**2);
     }
     if(autumn)color.lerp(bronze,t*t*.86);
     if(vein)color.lerp(new C(dry?0xdab472:0xb3cd62),close ? .39:.19);
     if(Math.abs(u)===1)color.multiplyScalar(1.12);
     const id=keep(p,color,(u+1)/2,t),n=cross.length;
     if(k&&u!==-1)indices.push(id-n-1,id-1,id,id-n-1,id,id-n);
    }
   }
   if(!young&&fine){
    const r=radius(base),collar=dry?0xcba265:0xabc461;
    tube(new V(0,base-Math.min(.045,base*.8),0),new V(0,base,0),r+.003,r+.009,dry?bronze:stem);
    tube(new V(0,base-.003,0),new V(0,base+.003,0),r+.01,r+.008,collar);
    if(i===Math.floor(N*.33))markers.collar=new V(0,base,0);
   }
  }
  for(let i=0;i<N;i++){
   const f=(i+.5)/N;
   blade(i,.04+(stemTop-(adult ? .13:.06))*f,i*Math.PI+.23*Math.sin(i*2.6),f,false);
  }
  if(!adult){
   blade(N,stemTop-.025,N*Math.PI,.95,true);
   if(N>0)blade(N+1,stemTop-.06,(N+1)*Math.PI+.14,.95,true);
  }
  if(adult){
   const tone=m.ear>=4?0x997039:0xc39d54;
   tube(new V(0,stemTop,0),new V(0,1,0),.012,.003,tone);
   markers.tassel=new V(0,.96,0);
   for(let i=0;i<(close?17:8);i++){
    const a=i*2.4,start=.79+.006*i,span=(.18+.07*Math.sin(i*3.4))*(1-.021*i);
    const steps=close?10:1;
    let last=new V(0,start,0);
    for(let k=1;k<=steps;k++){
     const t=k/steps,p=point(a+.18*t,span*(1-(1-t)**1.6),start+(.935+.03*Math.cos(i)-start)*t);
     tube(last,p,.006-.003*t,.005-.003*t,tone,close?5:3);
     if(close&&k>1){
      const bract=p.clone().add(point(a+k*2.4,.013,.009));
      tube(p,bract,.004,.001,0xe4c27b,4);
     }
     last=p;
    }
   }
  }
  if(m.ear){
   const r=.047+m.ear*.006,tip=new V(.18,.57,.065);
   const husk=m.ear>=5?0xc5a05b:0x83a43f;
   tube(new V(0,.36,0),new V(.115,.46,.042),.019,r,husk);
   tube(new V(.115,.46,.042),tip,r,.018,husk);
   markers.ear=new V(.13,.48,.046);
   if(close)for(let i=0;i<14;i++){
    const a=i*2.4,p=new V(.115,.46,.042).add(point(a,r,.003));
    tube(p,tip,.007,.002,i%2?husk:0xa6ad56,4);
   }
   const silk=m.ear===1?0xffdead:m.ear===2?0xcc9056:0x71462d;
   for(let i=0;i<(close?29:4);i++){
    const a=i*2.4,end=tip.clone().add(point(a,.042+.045*(i%5)/5,m.ear===1 ? .022:-.011));
    end.x+=.05;
    const mid=tip.clone().add(point(a,.028,.04+.009*Math.sin(i)));
    tube(tip,mid,.0028,.002,silk,3);tube(mid,end,.002,.0007,silk,3);
   }
  }
  // Shared profile preserves identical scale at every row, regardless of rotation.
  function bound(p){
   p.y=Math.min(1,Math.max(0,p.y));
   const r=Math.hypot(p.x,p.z),ratio=profile(p.y)/r;
   if(ratio<1){p.x*=ratio;p.z*=ratio}
   return p;
  }
  const v=new V();
  for(let j=0;j<coords.length;j+=3)bound(v.fromArray(coords,j)).toArray(coords,j);
  for(const p of Object.values(markers))bound(p);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.userData.markers=markers;
  return geometry;
 }
 const api=Object.freeze({mesh,shoulder,tipWidth});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else window.BacterMaiz=api;
})();
