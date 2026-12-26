'use strict';
// Context only. The extent, buildings and paths come from the original viewer.
// Grass and field texture carry no information about individual observations.
window.bacterTerrain=function(T,g,scene,notify=()=>{}){
 const site=new T.Group(),apron=new T.Group(),details=new T.Group(),fullGround=new T.Group(),areaGround=new T.Group(),buildings=new T.Group();
 scene.add(site,apron,details);site.add(fullGround,areaGround,buildings);
 const {left,right,rear,front}=g.SITE;
 let seed=58391;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const box=new T.BoxGeometry(),flat=new T.PlaneGeometry().rotateX(-Math.PI/2),maps=new Map();
 const pbr=new Map();let loaded=0;
 // Each photographic map is decoded once; the procedural maps remain as a fallback.
 function photographic(kind){
  const key=({darkGrass:'grass',earth:'drySoil'})[kind]||kind;
  const sources=globalThis.BacterPBR?.[key];
  if(!sources)return null;
  if(!pbr.has(key)){
   const loader=new T.TextureLoader();
   pbr.set(key,Promise.all(['color','roughness','normal'].map(k=>new Promise((resolve,reject)=>{
    loader.load(sources[k],resolve,undefined,reject);
   }))).then(([color,roughness,normal])=>{
    color.colorSpace=T.SRGBColorSpace;
    return {color,roughness,normal};
   }));
  }
  return pbr.get(key);
 }
 const completed=new Set();
 function material(kind,rx=1,rz=1,bump=.035,tint=0xffffff,rotation=0){
  if(!maps.has(kind))maps.set(kind,globalThis.BacterTexturas.pixels(kind));
  const {color,relief,size}=maps.get(kind);
  function texture(data,albedo){
   const map=new T.DataTexture(data,size,size);
   if(albedo)map.colorSpace=T.SRGBColorSpace;
   map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(rx,rz);
   map.center.set(.5,.5);map.rotation=rotation;
   map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;
   map.generateMipmaps=true;map.needsUpdate=true;map.anisotropy=4;
   return map;
  }
  const result=new T.MeshStandardMaterial({color:tint,map:texture(color,true),bumpMap:texture(relief,false),bumpScale:bump,roughness:kind==='roof'?.72:.96});
  photographic(kind)?.then(({color,roughness,normal})=>{
   function mapped(original){
    const map=original.clone();
    map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(rx,rz);map.center.set(.5,.5);map.rotation=rotation;
    map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
    return map;
   }
   result.map.dispose();result.bumpMap.dispose();
   result.map=mapped(color);result.bumpMap=null;result.roughnessMap=mapped(roughness);result.normalMap=mapped(normal);
   result.normalScale.set(.68,.68);result.needsUpdate=true;
   const key=({darkGrass:'grass',earth:'drySoil'})[kind]||kind;
   if(!completed.has(key)){completed.add(key);loaded++}
   notify(loaded);
  }).catch(()=>{/* offline or decode error: preserve procedural fallback */});
  return result;
 }
 function mesh(group,geo,mat,x,y,z,w,h,d){
  const a=new T.Mesh(geo,mat);a.scale.set(w,h,d);a.position.set(x,y,z);
  a.receiveShadow=true;a.castShadow=geo!==flat;group.add(a);return a;
 }
 function land(group,mat,x0,x1,z0,z1,y){
  return mesh(group,flat,mat,(x0+x1)/2,y,(z0+z1)/2,x1-x0,1,z1-z0);
 }
 const grass=material('grass',13,18,.10);
 land(fullGround,grass,left,right,rear,front,-.06);
 land(areaGround,material("grass",13,10,.10),g.AREA_SITE.left,g.AREA_SITE.right,g.AREA_SITE.rear,g.AREA_SITE.front,-.06);
 // Clip the inspection cutaway at the surrounding aisle, using the plan's margins.
 const first=g.sceneBlocks(0)[0].x-g.WIDTH/2,last=-first;
 const outer=last+g.ROW_MARGIN,edge=g.LENGTH/2+g.PLANT_MARGIN;
 land(apron,material('grass',6,3,.08),-outer,outer,-edge,edge,-.045);
 function path(group,x0,x1,z0,z1){
  const w=x1-x0,l=z1-z0,longX=w>l;
  const track=material('path',Math.max(1,(longX?w:l)/3),1,.025,0xffffff,longX?0:Math.PI/2);
  land(group,track,x0,x1,z0,z1,-.044);
 }
 for(const bounds of g.SITE_PATHS)path(fullGround,...bounds);
 for(const bounds of g.AREA_PATHS)path(areaGround,...bounds);
 const soil=material('drySoil',3,4,.08),canopy=material('darkGrass',4,5,.06,0xcad1bd),furrows=material('earth',1,4,.055);
 // A shared low-detail maize mesh, not records or inferred phenological stages.
 const model={leaves:7,fill:'#527f35',stem:'#527839'};
 const rows=9,plants=28;
 const leaves=new T.InstancedMesh(window.BacterMaiz.mesh(T,'context',model,0),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.93}),g.CONTEXT_PLOTS.length*rows*plants);
 const obj=new T.Object3D(),green=new T.Color();
 let count=0;
 for(const {row,x,z,w,l} of g.CONTEXT_PLOTS){
  land(site,row>2?soil:canopy,x,x+w,z,z+l,-.026);
  for(let i=0;i<rows;i++){
   const center=x+(i+.5)*w/rows;
   if(row>2)land(site,furrows,center-.12,center+.12,z+.10,z+l-.10,-.019);
   for(let k=0;k<plants;k++){
    obj.position.set(center+(random()-.5)*.12,-.018,z+.16+(k+.5)*(l-.32)/plants);
    // Back two rows are lighter as in the aerial reference; all are maize.
    const spread=row>2?.23:.64;
    obj.scale.set(spread+random()*.10,(row>2?.22:.96)+random()*(row>2?.22:.40),spread+random()*.10);
    obj.rotation.set(0,random()*Math.PI*2,0);
    obj.updateMatrix();leaves.setMatrixAt(count,obj.matrix);
    leaves.setColorAt(count++,green.setHSL(.17+random()*.07,row>2?.13:.24,(row>2?.73:.51)+random()*.21));
   }
  }
 }
 leaves.count=count;leaves.receiveShadow=true;site.add(leaves);
 const masonry=material('masonry',2,2,.045),seams=material('roof',1,2,.016);
 const flatRoof=new T.MeshStandardMaterial({color:0xc9b38b,roughness:.94});
 for(const {x,z,w,d,h,roof,kind} of g.BUILDINGS){
  if(kind==='cev'||kind==='annex'){
   mesh(buildings,box,masonry,x,h/2,z,w,h,d);mesh(buildings,box,flatRoof,x,h+.06,z,w+.10,.12,d+.10);
   if(kind==='cev')for(const side of [-1,1]){
    mesh(buildings,box,flatRoof,x+side*w/2,h+.18,z,.11,.25,d);mesh(buildings,box,flatRoof,x,h+.18,z+side*d/2,w,.25,.11);
   }
   continue;
  }
  // Keep the previously defined ridge height and footprint.
  const rise=h*.23,half=w/2,eave=h-rise;
  mesh(buildings,box,masonry,x,eave/2-.03,z,w,eave+.06,d);
  const roofMat=material('roof',Math.max(1,w/3),Math.max(1,d/4),.026,new T.Color(roof).lerp(new T.Color(0xffffff),.46)),pitch=Math.atan2(rise,half);
  const triangle=new T.Shape();triangle.moveTo(-half,0);triangle.lineTo(0,rise);triangle.lineTo(half,0);triangle.closePath();
  const facade=new T.ShapeGeometry(triangle);
  for(const side of [-1,1]){
   mesh(buildings,facade,masonry,x,eave,z+side*d/2,1,1,1).rotation.y=side===1?Math.PI:0;
   mesh(buildings,box,roofMat,x+side*half/2,eave+rise/2,z,Math.hypot(half,rise),.07,d).rotation.z=-side*pitch;
  }
  mesh(buildings,box,seams,x,h+.03,z,.14,.09,d);
 }
 // Contextual tree masses transcribed from owner GPS screenshot; no individual observations.
 const treePoints=[...g.GPS_TREES,...g.GPS_ORCHARD.map(([x,z],i)=>[x,z,1.9+((i*7)%10)*.11,.65+((i*3)%5)*.05])];
 const trunks=new T.InstancedMesh(new T.CylinderGeometry(.77,1,1,6),new T.MeshStandardMaterial({color:0x51432c,roughness:1}),treePoints.length);
 const crowns=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({roughness:1}),treePoints.length*8);
 let crownIndex=0;
 treePoints.forEach(([x,z,h,r],index)=>{
  obj.position.set(x,h*.28,z);obj.scale.set(Math.max(.035,r*.06),h*.56,Math.max(.035,r*.06));obj.rotation.set(0,0,0);obj.updateMatrix();trunks.setMatrixAt(index,obj.matrix);
  for(let j=0;j<8;j++){
   const a=j*2.39996,spread=j===0?0:r*(.33+.24*random());
   obj.position.set(x+Math.cos(a)*spread,h*(.60+.26*random()),z+Math.sin(a)*spread);
   obj.scale.set(r*(.48+.24*random()),h*(.19+.12*random()),r*(.46+.26*random()));obj.rotation.set(random()*.3,a,random()*.3);obj.updateMatrix();crowns.setMatrixAt(crownIndex,obj.matrix);
   crowns.setColorAt(crownIndex++,green.setHSL(.285+random()*.04,.37+random()*.20,.10+random()*.09));
  }
 });
 crowns.castShadow=true;crowns.receiveShadow=true;trunks.castShadow=true;trunks.receiveShadow=true;buildings.add(trunks,crowns);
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
 return (fullSite,block,scale,area=false)=>{
  fullGround.visible=!area;areaGround.visible=area;buildings.visible=!area;
  site.visible=fullSite;apron.visible=!fullSite&&!block;details.visible=!block&&scale>18;details.position.z=fullSite?g.sceneBlocks(0)[0].z:0;
 };
};
