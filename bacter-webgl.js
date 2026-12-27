'use strict';
// Same projection and picking coordinates as the original plan. No separate animation loop.
window.bacterRenderer = (g,refresh)=>{
 const T=window.THREE, V=T.Vector3;
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),sun=new T.DirectionalLight(0xffecc8,2.3);
 scene.add(new T.HemisphereLight(0xe1f2ff,0xb8a381,1.7),sun);
 sun.castShadow=true;
 sun.shadow.mapSize.set(1024,1024);
 sun.shadow.normalBias=.006;
 let lastLayout='',lastFrame='',lastRecords=null,shadowKey='',textureVersion=0;
 const terrain=window.bacterTerrain(T,g,scene,loaded=>{
   textureVersion++;
   const canvas=document.querySelector('#scene');
   if(canvas)canvas.dataset.pbrMaterials=String(loaded);
   refresh();
 });
 scene.add(sun.target);
 const frame=document.createElement('canvas'),buffer=frame.getContext('2d');
 const soil=new T.TextureLoader().load('referencias/suelo-blender.webp',()=>{textureVersion++;refresh()});
 soil.colorSpace=T.SRGBColorSpace;
 soil.wrapS=soil.wrapT=T.RepeatWrapping;soil.repeat.set(2,4);
 const mat=(color,params={})=>new T.MeshStandardMaterial({color,roughness:.84,...params});
 const metal=mat(0xbfc4c0,{metalness:.36,roughness:.62});
 const footing=mat(0x777a72,{roughness:.84});
 // Repeatable weathering, small texture, no external assets or extra geometry.
 const filmPixels=new Uint8Array(64*64*4);
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const i=4*(64*y+x),streak=.5+.5*Math.sin(x*Math.PI/16+.15*Math.sin(y*Math.PI/16)),
   haze=.5+.5*Math.sin(x*.29+y*.21)*Math.sin(y*.17-x*.11),
   speck=.5+.5*Math.sin(x*2.13+y*3.07)*Math.cos(x*3.29-y*1.67),
   value=Math.round(215+19*haze+10*streak+6*speck);
  filmPixels[i]=value;filmPixels[i+1]=Math.min(255,value+5);filmPixels[i+2]=Math.min(255,value+8);filmPixels[i+3]=Math.round(194+33*haze+17*streak+7*speck);
 }
 const filmMap=new T.DataTexture(filmPixels,64,64);
 filmMap.colorSpace=T.SRGBColorSpace;filmMap.wrapS=filmMap.wrapT=T.RepeatWrapping;filmMap.repeat.set(3,6);filmMap.generateMipmaps=true;
 filmMap.minFilter=T.LinearMipMapLinearFilter;filmMap.magFilter=T.LinearFilter;filmMap.needsUpdate=true;
 const film=mat(0xe4ede9,{map:filmMap,transparent:true,opacity:.29,depthWrite:false,roughness:.47,side:T.DoubleSide});
 // Grazing rays reflect more sky than a perpendicular view of the film.
 film.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',[
   'float grazing = pow(1.0 - abs(dot(normalize(vViewPosition),normal)), 3.0);',
   'outgoingLight += vec3(0.21,0.26,0.29)*grazing;',
   'diffuseColor.a = mix(diffuseColor.a,0.66,grazing);',
   '#include <opaque_fragment>'
  ].join('\n'));
 };
 const earth=mat(0xd0b599,{map:soil,bumpMap:soil,bumpScale:.022});
 const leaf=mat(0xffffff,{vertexColors:true,side:T.DoubleSide,roughness:.77});
 // A fine, neutral leaf texture is applied only in the isolated close-up.
 const leafPixels=new Uint8Array(128*256*4);
 for(let y=0;y<256;y++)for(let x=0;x<128;x++){
  const u=x/127,v=y/255,mid=Math.abs(u-.5),
   longitudinal=Math.abs(Math.sin(Math.PI*(u*21+.17*Math.sin(v*11)))),
   fine=Math.abs(Math.sin(Math.PI*(u*51+v*1.2))),
   shade=mid<.018?255:Math.round(229+16*longitudinal+7*fine+2*Math.sin(v*72+u*67)),i=4*(y*128+x);
  leafPixels[i]=shade;leafPixels[i+1]=Math.min(255,shade+3);leafPixels[i+2]=Math.min(255,shade+1);leafPixels[i+3]=255;
 }
 const leafMap=new T.DataTexture(leafPixels,128,256);leafMap.colorSpace=T.SRGBColorSpace;
 leafMap.generateMipmaps=true;leafMap.minFilter=T.LinearMipMapLinearFilter;leafMap.magFilter=T.LinearFilter;leafMap.needsUpdate=true;
 const closeLeaf=mat(0xffffff,{map:leafMap,vertexColors:true,side:T.DoubleSide,roughness:.63});
 const unit=new T.BoxGeometry(), ball=new T.SphereGeometry(1,10,7);
 const ring=new T.RingGeometry(.046,.063,16).rotateX(-Math.PI/2);
 const empty=mat(0xd9d3ba,{side:T.DoubleSide});
 const kernel=mat(0xedb450), cache=new Map();
 const {WIDTH:W,LENGTH:L,ROOF_HEIGHT:H,SHOULDER_HEIGHT:S}=g;
 const arch=Array.from({length:33},(_,i)=>new V(-W/2*Math.cos(i*Math.PI/32),S+(H-S)*Math.sin(i*Math.PI/32),0));
 const rib=new T.TubeGeometry(new T.CatmullRomCurve3(arch),36,.024,6,false);
 const skin=new T.PlaneGeometry(1,1,32,1);
 for(let i=0;i<66;i++){const p=arch[i%33];skin.attributes.position.setXYZ(i,p.x,p.y,i<33?-L/2:L/2)}
 skin.computeVertexNormals();
 const outline=new T.Shape();
 outline.moveTo(-W/2,S);
 for(const point of arch)outline.lineTo(point.x,point.y);
 outline.lineTo(W/2,S);outline.closePath();
 const endFilm=new T.ShapeGeometry(outline);
 const trim=mat(0x9e9782,{roughness:.65,metalness:.21});
 const translucent=mat(0xf1e2ca,{transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide});
 // Illustrative anti-aphid screen: two distinct perpendicular threads, mipmapped for distant views.
 const netPixels=new Uint8Array(32*32*4);
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const i=(y*32+x)*4,thread=x<4||y<4;netPixels[i]=205;netPixels[i+1]=211;netPixels[i+2]=204;netPixels[i+3]=thread?210:25;
 }
 const netMap=new T.DataTexture(netPixels,32,32);netMap.colorSpace=T.SRGBColorSpace;netMap.wrapS=netMap.wrapT=T.RepeatWrapping;netMap.repeat.set(220,52);netMap.generateMipmaps=true;netMap.minFilter=T.LinearMipMapLinearFilter;netMap.magFilter=T.LinearFilter;netMap.needsUpdate=true;
 const sideMesh=mat(0xe5e8df,{map:netMap,transparent:true,opacity:.57,depthWrite:false,side:T.DoubleSide});
 const doorMap=netMap.clone();doorMap.repeat.set(38,96);doorMap.needsUpdate=true;
 const doorMesh=mat(0xe5e8df,{map:doorMap,transparent:true,opacity:.57,depthWrite:false,side:T.DoubleSide});
 const sidePlane=new T.PlaneGeometry(1,1);
 const measured=mat(0x90c6bd);

 // Geometry is immutable and shared by instances. The close-up uses a finer mesh.
 function maize(stage,m,level){
  const key=stage+'/'+level;
  if(!cache.has(key))cache.set(key,window.BacterMaiz.mesh(T,stage,m,level));
  return cache.get(key);
 }
 const batches=new Map(),obj=new T.Object3D();
 function add(geo,material,x,y,z,sx=1,sy=1,sz=1,yaw=0,tilt=0){
  const key=geo.id+'/'+material.id;
  if(!batches.has(key)){
   const mesh=new T.InstancedMesh(geo,material,800);
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=!material.transparent&&material!==earth;mesh.receiveShadow=true;
   scene.add(mesh);batches.set(key,mesh);
  }
  const mesh=batches.get(key);
  obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);obj.rotation.set(0,yaw,tilt);obj.updateMatrix();
  mesh.setMatrixAt(mesh.count++,obj.matrix);
 }
 function tunnel(x,z,cover,focus,aerial){
  add(unit,earth,x,-.057,z,W,.11,L);
  if(focus)for(let i=1;i<=7;i++)add(unit,earth,x+g.rowX(i),-.025,z,.32,.062,L-.6);
  if(aerial)return;
  for(let i=0;i<=8;i++){
   const at=z-L/2+i;
   add(rib,metal,x,0,at);
   for(const side of [-1,1]){
    add(unit,metal,x+side*W/2,S/2,at,.042,S,.042);
    // Small illustrative post bases. Do not change the roof envelope or coordinates.
    add(unit,footing,x+side*(W/2-.05),.035,at,.12,.08,.12);
   }
  }
  for(const i of [0,8,16,24,32])add(unit,metal,x+arch[i].x,arch[i].y,z,.036,.036,L);
  for(const side of [-1,1]){
   add(unit,metal,x+side*W/2,.65,z,.024,.024,L);
   add(unit,earth,x+side*W/2,.078,z,.07,.16,L);
   if(cover)add(sidePlane,sideMesh,x+side*(W/2+.003),S/2,z,L,S,1,Math.PI/2);
   for(const end of [-1,1]){
    const at=z+end*L/2;
    add(unit,metal,x+side*.46,1.2,at,.044,2.4,.04);
    add(unit,metal,x+side*1.28,.7,at,.024,2.06,.025,0,side*.86);
   }
  }
  for(const end of [-1,1]){
   add(unit,metal,x,1.94,z+end*L/2,.95,.045,.04);
   if(cover){
    add(endFilm,translucent,x,0,z+end*L/2);
    add(sidePlane,doorMesh,x,1.20,z+end*(L/2+.01),.92,2.40,1);
    for(const side of [-1,1])add(sidePlane,sideMesh,x+side*(W/2+.46)/2,S/2,z+end*(L/2+.008),W/2-.46,S,1);
    add(unit,trim,x+.32,.96,z+end*(L/2+.04),.12,.025,.04);
   }
  }
  if(cover)add(skin,film,x,0,z);
 }
 const render=({ctx,w,h,dpr,bs,spots,state,dist,scale,project,cx,cz,cover,solar,fullSite,aerial,records})=>{
  if(renderer.getContext().isContextLost())throw Error('WebGL');
  const light=solar?.p||{x:-.6,up:.86,z:.43};
  const detail=!!state.block&&scale>51;
  const origin=project(cx,0,cz),a=state.yaw,b=state.pitch;
  const area=fullSite&&state.scope==="area",bounds=area?g.AREA_SITE:g.SITE;
  const layout=[fullSite,area,state.block,detail,aerial,cover,scale>18].join('/');
  const illumination=[light.x,light.up,light.z,solar?.shade].join('/');
  const frameKey=[layout,w,h,dpr,scale,a,b,origin.x,origin.y,dist,cx,cz,illumination,textureVersion].join('/');
  if(lastFrame===frameKey&&records===lastRecords){
   ctx.drawImage(frame,0,0,w,h);return;
  }
  const rebuild=layout!==lastLayout||records!==lastRecords;
  if(rebuild){
  terrain(fullSite,state.block,scale,area);
  film.opacity=fullSite ? .40 : .35;
  for(const mesh of batches.values())mesh.count=0;
  if(fullSite)for(const b of g.OTHER_TUNNELS)tunnel(b.x,b.z,b.covered,false,false);
  for(const b of bs)tunnel(b.x,b.z,cover&&!aerial,!!state.block,aerial);
  for(const p of spots){
   const {wx:x,wz:z,model:m}=p;
   if(!p.stage){
    add(ring,empty,x,.012,z);
    // A height-only reading is a ruler, never an inferred plant.
    if(p.measured>0)add(unit,measured,x,p.measured/2,z,.016,p.measured,.016);
   }
   else if(m.seed)add(ball,kernel,x,.03,z,.045,.024,.035);
   else add(maize(p.stage,m,detail?1:0),leaf,x,.007,z,m.reach,m.height-.007,m.reach,(p.plant*17+p.row*13)%31);
  }
  for(const mesh of batches.values()){mesh.visible=mesh.count>0;if(mesh.visible)mesh.instanceMatrix.needsUpdate=true}
   lastRecords=records;lastLayout=layout;
  }
  const size=fullSite?Math.hypot(bounds.front-bounds.rear,bounds.right-bounds.left)/2:state.block?5:13;
  const target=sun.target.position;
  target.set(fullSite?(bounds.left+bounds.right)/2:0,0,fullSite?(bounds.rear+bounds.front)/2:0);
  sun.position.set(light.x,Math.max(.03,light.up),light.z).normalize().multiplyScalar(size+35).add(target);
  sun.intensity=solar&&!solar.shade?0:2.35;
  Object.assign(sun.shadow.camera,{left:-size,right:size,top:size,bottom:-size,near:.1,far:2*size+70});
  sun.shadow.camera.updateProjectionMatrix();
  // Orbit, zoom and hover do not move the light or the objects.
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=rebuild||shadowKey!==illumination;
  shadowKey=illumination;
  const camera=dist?new T.PerspectiveCamera(360/Math.PI*Math.atan(h/(2*scale*dist)),w/h,.01,300):new T.OrthographicCamera(-w/2/scale,w/2/scale,h/2/scale,-h/2/scale,.01,300);
  camera.rotation.set(-b,a,0,'YXZ');
  camera.position.set(cx,0,cz);camera.translateZ(dist||120);
  camera.setViewOffset(w,h,w/2-origin.x,h/2-origin.y,w,h);
  const ratio=g.renderPixelRatio(w,h,dpr);
  const width=Math.round(w*ratio),height=Math.round(h*ratio);
  if(renderer.domElement.width!==width||renderer.domElement.height!==height)renderer.setSize(width,height,false);
  renderer.render(scene,camera);
  if(frame.width!==width||frame.height!==height){frame.width=width;frame.height=height}
  buffer.globalCompositeOperation='copy';
  buffer.drawImage(renderer.domElement,0,0);
  ctx.drawImage(frame,0,0,w,h);
  lastFrame=frameKey;
 };
 // Share the WebGL context and plant definition, but keep the inspection camera
 // independent of the site and its cached frame.
 const studio=new T.Scene(),key=new T.DirectionalLight(0xfff4e4,1.85),rim=new T.DirectionalLight(0xe8f4ff,1.05);
 key.position.set(-3,4,3);rim.position.set(2,2,-4);
 studio.add(new T.HemisphereLight(0xe6f1ff,0xc3bdad,1.5),key,rim);
 const subject=new T.Mesh(ball,closeLeaf);
 studio.add(subject);
 render.inspect=({ctx,w,h,dpr,stage,model,scale,yaw,pitch,center})=>{
  if(renderer.getContext().isContextLost())throw Error('WebGL');
  const geometry=maize(stage,model,2);
  subject.geometry=geometry;
  subject.scale.set(model.reach,model.height,model.reach);
  const camera=new T.OrthographicCamera(-w/(2*scale),w/(2*scale),h/(2*scale),-h/(2*scale),.001,60);
  camera.rotation.set(-pitch,yaw,0,'YXZ');
  camera.position.set(0,center,0);camera.translateZ(20);
  const ratio=g.renderPixelRatio(w,h,dpr,2,1200000);
  const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
  if(renderer.domElement.width!==width||renderer.domElement.height!==height)renderer.setSize(width,height,false);
  renderer.render(studio,camera);ctx.drawImage(renderer.domElement,0,0,w,h);
  const points={};
  for(const [name,v] of Object.entries(geometry.userData.markers)){
   const p=v.clone().applyMatrix4(subject.matrixWorld).project(camera);
   points[name]={x:(1+p.x)*w/2,y:(1-p.y)*h/2};
  }
  return points;
 };
 return render;
};
