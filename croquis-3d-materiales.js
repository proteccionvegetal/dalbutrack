'use strict';
// Visual skin only. All geometry, hit testing and record handling live in croquis-3d.js.
globalThis.DalbuMaterials=Object.freeze({
 create(ctx, invalidate, width, length, roofHeight, shoulderHeight){
  const image=new Image();
  image.onload=invalidate;
  image.src='./referencias/suelo-blender.webp';
  const L=length/2,W=width/2;
  const poly=points=>{ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();};
  const fill=(points,color)=>{poly(points);ctx.fillStyle=color;ctx.fill();};
  const line=(points,color,w)=>{ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke();};
  const plane=(bp,x0,x1,z0,z1,y=0)=>[bp(x0,y,z0),bp(x1,y,z0),bp(x1,y,z1),bp(x0,y,z1)];
  const shift=(p,x,y)=>({x:p.x+x,y:p.y+y});
  const shadow=(p,rx,ry,color)=>{ctx.beginPath();ctx.ellipse(p.x,p.y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();};
  function backdrop(w,h){
    const grd=ctx.createLinearGradient(0,0,0,h);

    grd.addColorStop(0,'#334a42');
    grd.addColorStop(.6,'#1a302b');
    grd.addColorStop(1,'#0d1918');
    ctx.fillStyle=grd;ctx.fillRect(0,0,w,h);
  }
  function ground(bp,quad,scale,aerial){
    const [a,b,,d]=quad;
    for(let i=4;i>=1;i--)fill(quad.map(p=>shift(p,scale*.025*i,Math.max(.65,scale*.045*i))),'#24372a14');
    if(!aerial){
      const bottom=plane(bp,-W,W,-L,L,-.075);
      for(let i=0;i<4;i++){const j=(i+1)%4;fill([quad[i],quad[j],bottom[j],bottom[i]],i%2?'#513d31':'#67503d');}
    }
    fill(quad,'#85705a');
    if(image.complete&&image.naturalWidth){
      ctx.save();poly(quad);ctx.clip();
      ctx.transform((b.x-a.x)/image.width,(b.y-a.y)/image.width,(d.x-a.x)/image.height,(d.y-a.y)/image.height,a.x,a.y);
      ctx.drawImage(image,0,0);ctx.restore();
    }
    poly(quad);ctx.strokeStyle='#4e4433';ctx.lineWidth=.85;ctx.stroke();
  }
  function bed(bp,x,highlight,scale){
    const near=-L+.38,far=L-.38,at=(off,y=0)=>[bp(x+off,y,near),bp(x+off,y,far)];
    fill(plane(bp,x-.188,x+.188,near,far),'#51362034');
    fill(plane(bp,x-.143,x+.149,near,far),'#be986b41');
    line(at(.139),'#4d352a72',Math.max(.55,scale*.021));
    line(at(-.130),'#e8bd844f',Math.max(.60,scale*.018));
    line(at(0),'#4a3425a3',Math.max(.72,scale*.021));
    if(highlight)line(at(0,.009),'#ffce61',Math.max(1.4,scale*.027));
  }
  const rise=roofHeight-shoulderHeight; // Render silhouette, not a measured height.
  const shellY=t=>shoulderHeight+Math.sin(t)*rise;
  const shellX=t=>-Math.cos(t)*W;
  const modelArc=(bp,z)=>[bp(-W,0,z),...Array.from({length:33},(_,i)=>{const t=Math.PI*i/32;return bp(shellX(t),shellY(t),z);}),bp(W,0,z)];
  const section=(bp,t)=>[bp(shellX(t),shellY(t),-L),bp(shellX(t),shellY(t),L)];
  function frame(bp,scale,cover,front){
    const near=bp(0,0,-L).depth>bp(0,0,L).depth?-L:L;
    if(front){
      if(cover){
        // Translucent visual surfaces only, with the proportions of the reference photo.
        for(const x of [-W,W]){
          const bottom=bp(x,.07,-L),top=bp(x,shoulderHeight-.05,-L);
          const film=ctx.createLinearGradient(bottom.x,bottom.y,top.x,top.y);
          film.addColorStop(0,'#36625832');film.addColorStop(.43,'#bddfd030');film.addColorStop(1,'#e2f1e56b');
          fill([bottom,bp(x,shoulderHeight,-L),bp(x,shoulderHeight,L),bp(x,.07,L)],film);
          line([bp(x,.20,-L),bp(x,.20,L)],'#98bcb78a',Math.max(.50,scale*.012));
        }
        for(let j=0;j<24;j++){
          const t=Math.PI*j/24,u=Math.PI*(j+1)/24;
          const [a,b]=section(bp,t),[c,d]=section(bp,u);
          const reflection=Math.exp(-Math.pow((j-7.8)/3.3,2));
          const sheen=Math.sin((j+.5)/24*Math.PI);
          const light=ctx.createLinearGradient(a.x,a.y,b.x,b.y);
          const opacity=.05+sheen*.065+reflection*.18;
          light.addColorStop(0,'rgba(207,229,222,'+(opacity*.62).toFixed(3)+')');
          light.addColorStop(.44,'rgba(233,246,242,'+opacity.toFixed(3)+')');
          light.addColorStop(1,'rgba(200,227,216,'+(opacity*.82).toFixed(3)+')');
          fill([a,b,d,c],light);
        }

      }
      const arch=modelArc(bp,near);
      if(cover){fill(arch,'#beddd225');
        if(near===L){
          const door=[bp(-.37,0,near),bp(-.37,1.50,near),bp(.37,1.50,near),bp(.37,0,near)];
          fill(door,'#395e5666');line(door,'#55776fb9',Math.max(.65,scale*.020));
          line([bp(.03,1.48,near),bp(.03,.04,near)],'#e8eee68e',Math.max(.65,scale*.014));
          if(scale>26)line([bp(.15,.76,near),bp(.25,.76,near)],'#e6e9dc',1.5);
        }
      }
      line(arch,'#2a514a',Math.max(1.15,scale*.047));
      line(arch.map(p=>shift(p,-.18,-.43)),'#d9eee3',Math.max(.65,scale*.017));
      return;
    }
    const zs=Array.from({length:7},(_,i)=>-L+i*(length/6)).sort((a,b)=>bp(0,0,a).depth-bp(0,0,b).depth);
    for(const z of zs){
      const arch=modelArc(bp,z);
      line(arch,'#395951bc',Math.max(.85,scale*.033));
      line(arch.map(p=>shift(p,-.15,-.38)),'#dceae2d9',Math.max(.50,scale*.012));
    }
    for(const x of [-W,W])line([bp(x,.07,-L),bp(x,.07,L)],'#395951ac',Math.max(.64,scale*.023));
    for(const t of [0,Math.PI*.27,Math.PI*.5,Math.PI*.73,Math.PI]){
      const rail=section(bp,t);
      line(rail,'#395951ac',Math.max(.8,scale*.031));
      line(rail.map(p=>shift(p,0,-.40)),'#dbece0ba',Math.max(.48,scale*.012));
    }
  }
  function site(bp,area,scale,aerial){
    const {left,right,rear,front}=area;
    const turf=plane(bp,left,right,rear,front,-.20);
    const [p,q,r,b]=turf;
    const grass=ctx.createLinearGradient(p.x,p.y,r.x===p.x?r.x+.1:r.x,r.y===p.y?r.y+.1:r.y);
    grass.addColorStop(0,'#839061');grass.addColorStop(.36,'#60774e');grass.addColorStop(.70,'#778553');grass.addColorStop(1,'#586946');
    if(!aerial)fill(turf.map(q=>shift(q,scale*.14,scale*.19)),'#354d35a0');
    fill(turf,grass);poly(turf);ctx.strokeStyle='#425938';ctx.lineWidth=1;ctx.stroke();
    const surface=-.15;
    // Small, deterministic strokes suggest uneven short grass without photo assets.
    ctx.save();poly(turf);ctx.clip();
    if(image.complete&&image.naturalWidth){
     ctx.save();ctx.globalCompositeOperation='soft-light';ctx.globalAlpha=.48;
     ctx.transform((q.x-p.x)/image.width,(q.y-p.y)/image.width,(b.x-p.x)/image.height,(b.y-p.y)/image.height,p.x,p.y);
     ctx.drawImage(image,0,0);ctx.restore();
    }
    let n=3317;const rand=()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296;};
    for(let i=0;i<1200;i++){
      const x=left+(right-left)*rand(),z=rear+(front-rear)*rand(),a=bp(x,surface,z),b=bp(x+.11+(rand()*.24),surface,z+.08);
      line([a,b],i%2?'#d1d19b33':'#213b223b',Math.max(.56,scale*.030));
    }
    ctx.restore();
    const path=(x0,x1,z0,z1)=>{
      fill(plane(bp,x0,x1,z0,z1,surface),'#9b845c');
      fill(plane(bp,x0+.07,x1-.07,z0+.05,z1-.05,surface),'#b49d79');
      for(let i=0;i<Math.min(220,Math.ceil((x1-x0)*(z1-z0)*2));i++){
       const x=x0+.05+rand()*Math.max(.01,x1-x0-.1), z=z0+.05+rand()*Math.max(.01,z1-z0-.1);
       const pt=bp(x,surface,z);
       shadow(pt,Math.max(.34,scale*.026),Math.max(.22,scale*.012),i%2?'#e0ca9a50':'#64513648');
      }
      if(x1-x0>z1-z0){
        for(const q of [.28,.68])line([bp(x0,surface,z0+(z1-z0)*q),bp(x1,surface,z0+(z1-z0)*q)],'#785f3c59',Math.max(.55,scale*.048));
      }else{
        for(const q of [.26,.72])line([bp(x0+(x1-x0)*q,surface,z0),bp(x0+(x1-x0)*q,surface,z1)],'#785f3c59',Math.max(.55,scale*.041));
      }
    };
    path(left+.12,right-.1,5.0,6.6);path(-11.25,-9.95,rear+.28,5.0);
    path(left+.28,right-.55,rear+.28,rear+1.15);
    path(-10.7,-8.4,6.55,front-.2);path(-28,14,20,22.1);
    for(let r=0;r<4;r++)for(let c=0;c<3;c++){
      const x=-24.25+(c-1)*6.42,z=-21.5+r*(8.75*3/4),w=5.73,l=6.75*3/4;
      fill(plane(bp,x-.12,x+w+.12,z-.10,z+l+.10,surface),'#314c30');
      fill(plane(bp,x,x+w,z,z+l,surface+.01),r<2?'#918061':'#46653b');
      for(let k=0;k<9;k++){
        const start=x+.26+k*.605;
        fill(plane(bp,start,start+.30,z+.20,z+l-.16,surface+.026),r<2?(k%2?'#b2a16c':'#998458'):(k%2?'#708c48':'#7c9854'));
        if(r>=2){
          // Textura de la parcela de referencia, sin representar observaciones.
          for(let j=0;j<36;j++){
            const leaf=bp(start+rand()*.37,surface+.05,z+.15+rand()*(l-.3));
            shadow(leaf,Math.max(.45,scale*.18),Math.max(.34,scale*.11),j%3?'#203e2985':'#b2bd5b88');
          }
        }
        if(scale>12)line([bp(start+.13,surface+.026,z+.25),bp(start+.13,surface+.026,z+l-.26)],r<2?'#cfbc8752':'#b5c7786b',Math.max(.50,scale*.025));
      }
    }
  }
  function contextTunnel(bp,scale,aerial,cover){
    const quad=plane(bp,-W,W,-L,L);
    fill(quad.map(p=>shift(p,scale*.058,scale*.085)),'#233a286e');
    fill(quad,'#798778');
    if(aerial){
      fill(plane(bp,-W+.06,W-.06,-L+.08,L-.08,.025),'#a5b4a4');
      for(let i=0;i<=5;i++){const z=-L+i*length/5;line([bp(-W+.09,.031,z),bp(W-.09,.031,z)],'#d9e3d0b0',Math.max(.45,scale*.038));}
      line([bp(0,.034,-L),bp(0,.034,L)],'#e5edd7',Math.max(.50,scale*.026));
      return;
    }
    if(cover){
      for(const x of [-W,W])fill([bp(x,0,-L),bp(x,shoulderHeight,-L),bp(x,shoulderHeight,L),bp(x,0,L)],'#8f9f8bb5');
      for(let j=0;j<15;j++){
        const t=Math.PI*j/15,u=Math.PI*(j+1)/15;
        const [a,b]=section(bp,t),[c,d]=section(bp,u);
        const h=Math.sin((t+u)*.5), v=Math.round(131+49*h);
        fill([a,b,d,c],'rgb('+v+','+(v+13)+','+(v+4)+')');
      }
    }
    const ends=[-L,L].sort((a,b)=>bp(0,0,a).depth-bp(0,0,b).depth);
    for(let j=0;j<=6;j++){const z=-L+j*length/6;if(z===ends[1])continue;line(modelArc(bp,z),'#dce6d096',Math.max(.45,scale*.033));}
    const near=ends[1],end=modelArc(bp,near);
    if(cover)fill(end,'#a3b49f');
    line(end,'#607966',Math.max(.64,scale*.042));
    if(cover&&near===L){
      const door=[bp(-.38,0,near),bp(-.38,1.54,near),bp(.38,1.54,near),bp(.38,0,near)];
      fill(door,'#859986');line(door,'#d0dac8',Math.max(.4,scale*.024));
    }
  }
  function plantShadow(p,scale,aerial,solar,project){
    const unit=scale*Math.min(.23,p.model.reach*(aerial?.44:.62));
    shadow(shift(p.ground,unit*.21,unit*.14+.2),Math.max(.85,unit),Math.max(.55,unit*(aerial?.63:.30)),'#261c1643');
    if(solar?.shade&&!p.model.seed&&scale>11){
      const sun=solar.p,reach=Math.min(4.7,p.model.height/Math.max(sun.up,.07));
      const tip=project(p.wx-sun.x*reach,.008,p.wz-sun.z*reach);
      const opacity=.12+sun.up*.11;
      line([p.ground,tip],'rgba(24,34,24,'+opacity.toFixed(3)+')',Math.max(.55,scale*.022));
      shadow(tip,Math.max(.7,unit*.5),Math.max(.4,unit*.19),'#1f2b1f27');
    }
  }
  return Object.freeze({backdrop,ground,bed,frame,site,contextTunnel,plantShadow,plane,fill});
 }
});
