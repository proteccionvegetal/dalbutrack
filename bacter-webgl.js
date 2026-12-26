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
 const terrain=window.bacterTerrain(T,g,scene);
 scene.add(sun.target);
 const frame=document.createElement('canvas'),buffer=frame.getContext('2d');
 let lastLayout='',lastFrame='',lastRecords=null,shadowKey='',textureVersion=0;
 const soil=new T.TextureLoader().load('referencias/suelo-blender.webp',()=>{textureVersion++;refresh()});
 soil.colorSpace=T.SRGBColorSpace;
 soil.wrapS=soil.wrapT=T.RepeatWrapping;soil.repeat.set(2,4);
 const mat=(color,params={})=>new T.MeshStandardMaterial({color,roughness:.84,...params});
 const metal=mat(0xc9c7b9,{metalness:.43,roughness:.38});
 const film=mat(0xe9f1ed,{transparent:true,opacity:.29,depthWrite:false,roughness:.36,side:T.DoubleSide});
 // Grazing rays reflect more sky than a perpendicular view of the film.
 film.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',[
   'float grazing = pow(1.0 - abs(dot(normalize(vViewPosition),normal)), 3.0);',
   'outgoingLight += vec3(0.21,0.26,0.29)*grazing;',
   'diffuseColor.a = mix(diffuseColor.a,0.84,grazing);',
   '#include <opaque_fragment>'
  ].join('\n'));
 };
 const earth=mat(0xd0b599,{map:soil,bumpMap:soil,bumpScale:.022});
 const leaf=mat(0xffffff,{vertexColors:true,side:T.DoubleSide});
 const unit=new T.BoxGeometry(), ball=new T.SphereGeometry(1,10,7);
 const ring=new T.RingGeometry(.046,.063,16).rotateX(-Math.PI/2);
 const empty=mat(0xd9d3ba,{side:T.DoubleSide});
 const kernel=mat(0xedb450), cache=new Map();
 const {WIDTH:W,LENGTH:L,ROOF_HEIGHT:H,SHOULDER_HEIGHT:S}=g;
 const arch=Array.from({length:33},(_,i)=>new V(-W/2*Math.cos(i*Math.PI/32),S+(H-S)*Math.sin(i*Math.PI/32),0));
 const rib=new T.TubeGeometry(new T.CatmullRomCurve3(arch),36,.019,6,false);
 const skin=new T.PlaneGeometry(1,1,32,1);
 for(let i=0;i<66;i++){const p=arch[i%33];skin.attributes.position.setXYZ(i,p.x,p.y,i<33?-L/2:L/2)}
 skin.computeVertexNormals();
 const outline=new T.Shape();
 outline.moveTo(-W/2,0);
 for(const point of arch)outline.lineTo(point.x,point.y);
 outline.lineTo(W/2,0);outline.closePath();
 const endFilm=new T.ShapeGeometry(outline);
 const trim=mat(0x9e9782,{roughness:.65,metalness:.21});
 const translucent=mat(0xf1e2ca,{transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide});
 const measured=mat(0x90c6bd);

 // A folded blade with alternating insertion, tapered tip and a paler collar.
 function maize(stage,m,detail){
  const key=stage+detail;
  if(cache.has(key))return cache.get(key);
  const xyz=[],rgb=[],index=[];
  function vertex(x,y,z,c){xyz.push(x,y,z);rgb.push(c.r,c.g,c.b);return xyz.length/3-1}
  function rod(a,b,r,s,color){
   const c=new T.Color(color),n=detail?6:3;
   const axis=b.clone().sub(a).normalize(),u=new V(0,0,1).cross(axis).normalize(),v=axis.clone().cross(u);
   const start=xyz.length/3;
   for(let i=0;i<=n;i++){
    const t=i*2*Math.PI/n,d=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t));
    vertex(...a.clone().addScaledVector(d,r).toArray(),c);
    vertex(...b.clone().addScaledVector(d,s).toArray(),c);
    const j=start+2*i;if(i)index.push(j-2,j-1,j,j,j-1,j+1);
   }
  }
  const top=m.tassel ? .78 : .86,N=m.leaves||1;
  rod(new V(),new V(0,top,0),.037,.014,m.stem);
  for(let i=0;i<N;i++){
   const f=(i+.4)/N,dry=i<(m.dry||0),ang=i*Math.PI+Math.sin(i*2.8)*.27;
   const y=.055+f*(top-.09),len=(.26+.72*Math.sin(Math.PI*f))*(stage==='VE'?.26:1);
   const c=new T.Color(dry?0xc3964e:m.fill).multiplyScalar(.75+.55*f);
   if(detail&&m.leaves)rod(new V(0,y-.016,0),new V(0,y+.008,0),.042-.02*f,.048-.02*f,dry?0xe4bc77:0x9fb65c);
   const steps=detail?10:4;
   for(let k=0;k<=steps;k++){
    const t=k/steps,a=ang+.23*t*t,breadth=(.026+.076*Math.sin(Math.PI*t**.72))*(1-t**5);
    const dist=.015+len*t**1.35;
    const rise=(stage==='VE'?1-y:(1-y)*(m.tassel ? .52 : 1))*t;
    const h=y+rise-(stage==='VE'?0:(1-y)*(.98-.96*f+(dry ? .25 : 0))*t*t);
    for(let j=-1;j<=1;j++){
     const z=j*breadth;
     const id=vertex(dist*Math.cos(a)-z*Math.sin(a),Math.max(.018,h+Math.abs(z)*.16+z*Math.sin(7*t)*.22),dist*Math.sin(a)+z*Math.cos(a),c.clone().multiplyScalar(j===0?1.22:.88));
     if(k&&j>-1)index.push(id-4,id-3,id,id-4,id,id-1);
    }
   }
  }
  if(m.tassel){
   rod(new V(0,top,0),new V(0,1,0),.014,.005,0xc39b50);
   for(let i=0;i<10;i++)rod(new V(0,.82+i*.006,0),new V(.16*Math.cos(i*2.4),.94,.16*Math.sin(i*2.4)),.009,.003,0xe3bd75);
  }
  if(m.ear){
   const r=.036+.009*m.ear;
   rod(new V(0,.34,0),new V(.085,.47,0),.025,r,m.fill);
   rod(new V(.085,.47,0),new V(.142,.58,0),r,.016,m.ear>=5?0xccab63:0x95ac46);
   for(let i=0;i<5;i++)rod(new V(.14,.58,0),new V(.19+i*.015,.61-i*.006,.03*Math.cos(i)),.006,.002,m.ear===1?0xffe5ab:0x904c21);
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  mesh.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  mesh.setIndex(index);mesh.computeVertexNormals();
  cache.set(key,mesh);return mesh;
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
   for(const side of [-1,1])add(unit,metal,x+side*W/2,S/2,at,.032,S,.032);
  }
  for(const i of [0,8,16,24,32])add(unit,metal,x+arch[i].x,arch[i].y,z,.036,.036,L);
  for(const side of [-1,1]){
   add(unit,metal,x+side*W/2,.65,z,.024,.024,L);
   add(unit,earth,x+side*W/2,.078,z,.07,.16,L);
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
    add(unit,film,x,.97,z+end*(L/2+.01),.9,1.94,.01);
    add(unit,trim,x+.32,.96,z+end*(L/2+.04),.12,.025,.04);
   }
  }
  if(cover)add(skin,film,x,0,z);
 }
 return ({ctx,w,h,dpr,bs,spots,state,dist,scale,project,cx,cz,cover,solar,fullSite,aerial,records})=>{
  if(renderer.getContext().isContextLost())throw Error('WebGL');
  const light=solar?.p||{x:-.6,up:.86,z:.43};
  const detail=!!state.block&&scale>51;
  const origin=project(cx,0,cz),a=state.yaw,b=state.pitch;
  const layout=[fullSite,state.block,detail,aerial,cover,scale>18].join('/');
  const illumination=[light.x,light.up,light.z,solar?.shade].join('/');
  const frameKey=[layout,w,h,dpr,scale,a,b,origin.x,origin.y,dist,cx,cz,illumination,textureVersion].join('/');
  if(lastFrame===frameKey&&records===lastRecords){
   ctx.drawImage(frame,0,0,w,h);return;
  }
  const rebuild=layout!==lastLayout||records!==lastRecords;
  if(rebuild){
  terrain(fullSite,state.block,scale);
  film.opacity=fullSite ? .55 : .29;
  for(const mesh of batches.values())mesh.count=0;
  if(fullSite)for(const b of g.OTHER_TUNNELS)tunnel(b.x,b.z,cover,false,false);
  for(const b of bs)tunnel(b.x,b.z,cover&&!aerial,!!state.block,aerial);
  for(const p of spots){
   const {wx:x,wz:z,model:m}=p;
   if(!p.stage){
    add(ring,empty,x,.012,z);
    // A height-only reading is a ruler, never an inferred plant.
    if(p.measured>0)add(unit,measured,x,p.measured/2,z,.016,p.measured,.016);
   }
   else if(m.seed)add(ball,kernel,x,.03,z,.045,.024,.035);
   else add(maize(p.stage,m,detail),leaf,x,.007,z,m.reach,m.height-.007,m.reach,(p.plant*17+p.row*13)%31);
  }
  for(const mesh of batches.values()){mesh.visible=mesh.count>0;if(mesh.visible)mesh.instanceMatrix.needsUpdate=true}
   lastRecords=records;lastLayout=layout;
  }
  const size=fullSite?Math.hypot(g.SITE.front-g.SITE.rear,g.SITE.right-g.SITE.left)/2:state.block?5:13;
  const target=sun.target.position;
  target.set(fullSite?(g.SITE.left+g.SITE.right)/2:0,0,fullSite?(g.SITE.rear+g.SITE.front)/2:0);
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
  const ratio=Math.min(dpr,1.6);
  const width=Math.round(w*ratio),height=Math.round(h*ratio);
  if(renderer.domElement.width!==width||renderer.domElement.height!==height)renderer.setSize(width,height,false);
  renderer.render(scene,camera);
  if(frame.width!==width||frame.height!==height){frame.width=width;frame.height=height}
  buffer.globalCompositeOperation='copy';
  buffer.drawImage(renderer.domElement,0,0);
  ctx.drawImage(frame,0,0,w,h);
  lastFrame=frameKey;
 };
};
