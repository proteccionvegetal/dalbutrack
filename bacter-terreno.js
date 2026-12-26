'use strict';
// Context only. The extent, buildings and paths come from the original viewer.
// Grass and field texture carry no information about individual observations.
window.bacterTerrain=function(T,g,scene){
 const site=new T.Group(),apron=new T.Group(),details=new T.Group();
 scene.add(site,apron,details);
 const {left,right,rear,front}=g.SITE;
 let seed=58391;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 function noise(){
  // Periodic octaves keep the surface continuous at the tile edges.
  const n=256,data=new Uint8Array(n*n*4),fields=[4,8,16,32,64,128].map(s=>({
   s,a:Float32Array.from({length:s*s},()=>random()-.5)
  }));
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   let v=176+55*(random()-.5);
   for(const {s,a} of fields){
    const u=x*s/n,w=y*s/n,i=Math.floor(u),j=Math.floor(w),p=u-i,q=w-j;
    const sample=(dx,dy)=>a[((j+dy)%s)*s+(i+dx)%s];
    v+=42*((1-q)*((1-p)*sample(0,0)+p*sample(1,0))+q*((1-p)*sample(0,1)+p*sample(1,1)));
   }
   const k=4*(y*n+x),c=Math.min(255,Math.max(20,v));
   data[k]=c;data[k+1]=c;data[k+2]=c;data[k+3]=255;
  }
  return data;
 }
 const pixels=noise(),box=new T.BoxGeometry(),flat=new T.PlaneGeometry().rotateX(-Math.PI/2);
 function material(color,rx=1,rz=1,bump=.035){
  const map=new T.DataTexture(pixels,256,256);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(rx,rz);
  map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;map.anisotropy=4;
  return new T.MeshStandardMaterial({color,map,bumpMap:map,bumpScale:bump,roughness:.94});
 }
 function mesh(group,geo,mat,x,y,z,w,h,d){
  const a=new T.Mesh(geo,mat);a.scale.set(w,h,d);a.position.set(x,y,z);
  a.receiveShadow=true;a.castShadow=geo!==flat;group.add(a);return a;
 }
 function land(group,mat,x0,x1,z0,z1,y){
  return mesh(group,flat,mat,(x0+x1)/2,y,(z0+z1)/2,x1-x0,1,z1-z0);
 }
 const grass=material(0x6d7d43,9,15,.08);
 land(site,grass,left,right,rear,front,-.06);
 // Clip the inspection cutaway at the surrounding aisle, using the plan's margins.
 const first=g.sceneBlocks(0)[0].x-g.WIDTH/2,last=-first;
 const outer=last+g.ROW_MARGIN,edge=g.LENGTH/2+g.PLANT_MARGIN;
 land(apron,material(0x738545,5,2,.08),-outer,outer,-edge,edge,-.045);
 const track=material(0xc6aa80,5,1),rut=material(0xad9066,4,1);
 function path(x0,x1,z0,z1){
  land(site,track,x0,x1,z0,z1,-.045);
  for(const f of [.28,.68]){
   const offset=(n,m)=>n+f*(m-n);
   if(x1-x0>z1-z0)land(site,rut,x0,x1,offset(z0,z1),offset(z0,z1)+.09,-.037);
   else land(site,rut,offset(x0,x1),offset(x0,x1)+.09,z0,z1,-.037);
  }
 }
 for(const bounds of g.SITE_PATHS)path(...bounds);
 const soil=material(0xa59562,2,2,.07),canopy=material(0x405d2c,2,2,.05),furrows=material(0x7c6845);
 // A shared low-detail maize mesh, not records or inferred phenological stages.
 const model={leaves:5,fill:'#64853c',stem:'#4d7438'};
 const rows=9,plants=28;
 const leaves=new T.InstancedMesh(window.BacterMaiz.mesh(T,'context',model,0),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.93}),g.CONTEXT_PLOTS.length*rows*plants);
 const obj=new T.Object3D(),green=new T.Color();
 let count=0;
 for(const {row,x,z,w,l} of g.CONTEXT_PLOTS){
  land(site,row>2?soil:canopy,x,x+w,z,z+l,-.026);
  for(let i=0;i<rows;i++){
   const center=x+(i+.5)*w/rows;
   land(site,furrows,center-.15,center+.15,z+.10,z+l-.10,-.019);
   for(let k=0;k<plants;k++){
    obj.position.set(center+(random()-.5)*.12,-.018,z+.16+(k+.5)*(l-.32)/plants);
    // Back two rows are lighter as in the aerial reference; all are maize.
    obj.scale.set(.36+random()*.13,(row>2?.58:1.03)+random()*.22,.36+random()*.13);
    obj.rotation.set(0,random()*Math.PI*2,0);
    obj.updateMatrix();leaves.setMatrixAt(count,obj.matrix);
    leaves.setColorAt(count++,green.setHSL(.18+random()*.045,row>2?.12:.19,.73+random()*.2));
   }
  }
 }
 leaves.count=count;leaves.receiveShadow=true;site.add(leaves);
 const masonry=material(0xeee2c8,2,1),seams=material(0xbab8ab,1,2);
 for(const {x,z,w,d,h,roof} of g.BUILDINGS){
  // Keep the previously defined ridge height and footprint.
  const rise=h*.23,half=w/2,eave=h-rise;
  mesh(site,box,masonry,x,eave/2-.03,z,w,eave+.06,d);
  const roofMat=material(roof,2,3,.014),pitch=Math.atan2(rise,half);
  const triangle=new T.Shape();triangle.moveTo(-half,0);triangle.lineTo(0,rise);triangle.lineTo(half,0);triangle.closePath();
  const facade=new T.ShapeGeometry(triangle);
  for(const side of [-1,1]){
   mesh(site,facade,masonry,x,eave,z+side*d/2,1,1,1).rotation.y=side===1?Math.PI:0;
   mesh(site,box,roofMat,x+side*half/2,eave+rise/2,z,Math.hypot(half,rise),.07,d).rotation.z=-side*pitch;
  }
  mesh(site,box,seams,x,h+.03,z,.14,.09,d);
 }
 // A sparse, instanced fringe follows the same boundaries as the cutaway.
 const blades=new T.BufferGeometry(),verts=[];
 for(let i=0;i<6;i++){
  const a=i*2.4,X=.014*Math.cos(a),Z=.014*Math.sin(a);
  verts.push(-X,0,-Z,X,0,Z,Z*4,.035+random()*.095,-X*4);
 }
 blades.setAttribute('position',new T.Float32BufferAttribute(verts,3));blades.computeVertexNormals();
 const edgeGrass=new T.InstancedMesh(blades,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:1}),3400);
 for(let i=0;i<edgeGrass.count;i++){
  const side=i%2?1:-1;
  if(i%5<3)obj.position.set((2*random()-1)*outer,-.044,side*(edge-random()*g.PLANT_MARGIN));
  else obj.position.set(g.sceneBlocks(0)[i%4].x+side*(g.WIDTH/2+random()*g.ROW_MARGIN*.55),-.044,(random()-.5)*g.LENGTH);
  obj.scale.setScalar(.45+random());obj.rotation.set(0,random()*6,0);obj.updateMatrix();
  edgeGrass.setMatrixAt(i,obj.matrix);
  edgeGrass.setColorAt(i,green.setHSL(.18+random()*.09,.46,.07+random()*.13));
 }
 edgeGrass.receiveShadow=true;details.add(edgeGrass);
 return (fullSite,block,scale)=>{
  site.visible=fullSite;apron.visible=!fullSite&&!block;details.visible=!block&&scale>18;details.position.z=fullSite?g.sceneBlocks(0)[0].z:0;
 };
};
