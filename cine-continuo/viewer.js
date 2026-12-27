import * as THREE from 'three';
import {GLTFLoader} from './vendor/examples/jsm/loaders/GLTFLoader.js';
import {RGBELoader} from './vendor/examples/jsm/loaders/RGBELoader.js';
import {OrbitControls} from './vendor/examples/jsm/controls/OrbitControls.js';
const qs=new URLSearchParams(location.search),film=qs.has('film'), status=document.querySelector('.status');
if(film)document.body.classList.add('film');
const compact=!film && (qs.has('lite') || (!qs.has('full') && (innerWidth<850 || navigator.hardwareConcurrency<=4)));
const renderer=new THREE.WebGLRenderer({antialias:!film||qs.has("aa"),alpha:false,preserveDrawingBuffer:film,powerPreference:'high-performance'});
renderer.setPixelRatio(film?1:Math.min(devicePixelRatio,compact?1:1.5,Math.sqrt((compact?850000:2200000)/(innerWidth*innerHeight))));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.AgXToneMapping??THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.84;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0xb1bdbb,.00075);scene.background=new THREE.Color('#b6c3c5');
const camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.08,1800);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.12;controls.minDistance=.6;controls.maxDistance=310;controls.maxPolarAngle=Math.PI*.495;controls.enablePan=true;controls.panSpeed=.7;controls.zoomSpeed=.8;
const point=(x,y,z)=>new THREE.Vector3(x,z,-y);
const set=(eye,focus,fov=50)=>{controls.enableDamping=false;controls.update();camera.position.fromArray(eye);controls.target.fromArray(focus);camera.fov=fov;camera.updateProjectionMatrix();controls.update();controls.enableDamping=true;};
const views={
 wide:[[-18,170,78],[-18,0,21],47],
 aerial:[[-37,48,54],[-6,0,-1],44],
 entry:[[-5.2,1.85,12],[-1,1.2,-8],56],
 inside:[[-8.85,1.75,-5.8],[-8.85,1.05,-13.1],59],
 lateral:[[-12.1,1.82,-4.4],[1,1.4,-10.2],58]};
set(...views.aerial);
const sun=new THREE.DirectionalLight(0xfff4df,1.6);sun.position.set(-47,80,39);sun.target.position.set(-5,0,0);sun.castShadow=true;sun.shadow.mapSize.set(film?2048:1024,film?2048:1024);Object.assign(sun.shadow.camera,{left:-55,right:55,top:55,bottom:-55,near:.1,far:210});sun.shadow.bias=-.0006;sun.shadow.normalBias=.04;sun.shadow.radius=3;scene.add(sun,sun.target);
scene.add(new THREE.HemisphereLight(0xb9d0e8,0x637150,.25));
const gl=renderer.getContext(),debug=gl.getExtension("WEBGL_debug_renderer_info");
const gpu=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):"Sin información";
const loading=new GLTFLoader().loadAsync(compact?"DalbuBacter-Lite.glb":"DalbuBacter-Dynamic.glb",e=>{if(e.lengthComputable)status.textContent="Cargando geometría · "+Math.round(100*e.loaded/e.total)+"%"});
const hdr=await new RGBELoader().loadAsync('sky.hdr');hdr.mapping=THREE.EquirectangularReflectionMapping;const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromEquirectangular(hdr).texture;scene.background=hdr;scene.backgroundBlurriness=.055;if('environmentIntensity' in scene)scene.environmentIntensity=.75;
const gltf=await loading;const model=gltf.scene;pmrem.dispose();scene.add(model);status.textContent='Aplicando texturas…';model.updateMatrixWorld(true);
const config=await (await fetch('dynamic-model.json')).json(),protos=Object.keys(config.groups);
const atlases=await Promise.all(['terrain-wide.webp','terrain-near.webp','earth-zoom/sentinel-1km.jpg'].map(async f=>{const t=await new THREE.TextureLoader().loadAsync(compact&&f.endsWith(".webp")?f.replace(".webp","-lite.webp"):f);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}));
const groundName=m=>m&&/(Pasto.*Poly Haven|Suelo.*Poly Haven|Camino.*Poly Haven|Campo circundante)/i.test(m.name);
const worldPlane=new THREE.Mesh(new THREE.PlaneGeometry(886,886),new THREE.MeshBasicMaterial({map:atlases[2],toneMapped:false}));worldPlane.rotation.x=-Math.PI/2;worldPlane.position.set(-18,-.14,21);scene.add(worldPlane);
const bakedGround=new THREE.MeshBasicMaterial({map:atlases[0],toneMapped:false,side:THREE.DoubleSide});
bakedGround.onBeforeCompile=shader=>{
 shader.uniforms.nearTerrain={value:atlases[1]};shader.uniforms.outerTerrain={value:atlases[2]};
 shader.vertexShader='varying vec2 vWide; varying vec2 vNear; varying vec2 vOuter;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvec3 wp=(modelMatrix*vec4(transformed,1.0)).xyz; vWide=vec2((wp.x+127.0)/218.0,(130.0-wp.z)/218.0);vNear=vec2((wp.x+54.5)/100.0,(59.5-wp.z)/100.0);vOuter=vec2((wp.x+461.0)/886.0,(464.0-wp.z)/886.0);');
 shader.fragmentShader='uniform sampler2D nearTerrain;uniform sampler2D outerTerrain; varying vec2 vWide; varying vec2 vNear; varying vec2 vOuter;\n'+shader.fragmentShader.replace('#include <map_fragment>','vec2 border=min(vNear,vec2(1.0)-vNear); float w=smoothstep(0.0,0.09,min(border.x,border.y));vec2 wb=min(vWide,vec2(1.0)-vWide);float ww=smoothstep(0.0,.19,min(wb.x,wb.y));vec4 wide=mix(texture2D(outerTerrain,clamp(vOuter,0.0,1.0)),texture2D(map,clamp(vWide,0.0,1.0)),ww);vec4 detail=texture2D(nearTerrain,clamp(vNear,0.0,1.0));diffuseColor *= mix(wide,detail,w);');
};
bakedGround.customProgramCacheKey=()=> 'cycles-ground-atlases-v2';
let count=0,triangles=0; const repeated=new Map();const wind={value:0}; const frontDoor={value:0},rearDoor={value:0};const canopyNodes=[];
model.traverse(o=>{ if(!o.isMesh)return;const m=o.material,ground=groundName(m),trans=m.transparent;count++;o.castShadow=!ground&&!trans;o.receiveShadow=!ground;
 if(ground){o.material=bakedGround;return;}
 if(/^Follaje/.test(m.name)&&!m.userData.adjusted){m.color.multiplyScalar(.54);m.roughness=1;m.envMapIntensity=.13;m.userData.adjusted=true;}
 if(m.name.includes('Maíz')&&!m.userData.wind){m.userData.wind=true;m.envMapIntensity=.65;m.roughness=.71;
 if(m.map){m.color.multiplyScalar(1.28);m.emissiveMap=m.map;m.emissive.setRGB(.14,.17,.065);}
 m.onBeforeCompile=shader=>{shader.uniforms.windT=wind;shader.vertexShader='uniform float windT;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat ph=0.0;\n#ifdef USE_INSTANCING\nph=instanceMatrix[3].x*.9+instanceMatrix[3].z*1.3;\n#endif\ntransformed.x+=sin(windT*1.75+ph+transformed.y*2.0)*.023*max(0.0,transformed.y); transformed.z+=cos(windT*1.41+ph)*.014*max(0.0,transformed.y);');};m.customProgramCacheKey=()=> 'maize-wind-v1';m.needsUpdate=true;}

 if(!m.userData.surface){
  m.userData.surface=true;
  if(/Acero/.test(m.name)){m.roughness=.43;m.metalness=.86;m.envMapIntensity=1.12;}
  if(/Polietileno/.test(m.name)){m.roughness=.48;m.opacity=.39;m.envMapIntensity=.6;}
  if(/Mampostería|Chapa|Malla/.test(m.name)&&m.map)m.map.anisotropy=Math.min(compact?2:8,renderer.capabilities.getMaxAnisotropy());
 }
 if(trans){
  m.depthWrite=false;m.side=THREE.DoubleSide;
  if(film&&/ambas[ _]puertas/i.test(o.name)){
   window.doorMesh=o.name;const door=m.clone();o.material=door;
   door.onBeforeCompile=shader=>{shader.uniforms.frontDoor=frontDoor;shader.uniforms.rearDoor=rearDoor;shader.vertexShader='uniform float frontDoor;uniform float rearDoor;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nif(transformed.x < -8.30 && transformed.x > -9.34){float hz=0.0;float a=0.0;if(abs(transformed.z+5.492)<0.025){hz=-5.492;a=frontDoor;}else if(abs(transformed.z+13.508)<0.025){hz=-13.508;a=rearDoor;}if(abs(a)>0.001){float dx=transformed.x+9.31;float dz=transformed.z-hz;transformed.x=-9.31+dx*cos(a)-dz*sin(a);transformed.z=hz+dx*sin(a)+dz*cos(a);}}');};door.customProgramCacheKey=()=> 'cinematic-door-mesh';door.needsUpdate=true;
  }
  return;
 }
 let top=o;while(top.parent&&top.parent!==model){top=top.parent;}if(protos.some(n=>top.name===n||o.name===n))return;
 if(!ground){const key=o.geometry.uuid+'|'+m.uuid; if(!repeated.has(key))repeated.set(key,[]);repeated.get(key).push(o);}
});
for(const child of model.children){if(/^(Copa|Follaje de copa)/.test(child.name)){const box=new THREE.Box3().setFromObject(child);if(!box.isEmpty())canopyNodes.push(box);}}
if(canopyNodes.length){const coreG=new THREE.IcosahedronGeometry(1,2),coreM=new THREE.MeshStandardMaterial({color:0x27401b,roughness:1,envMapIntensity:.14});const core=new THREE.InstancedMesh(coreG,coreM,canopyNodes.length);let v=new THREE.Vector3(),c=new THREE.Vector3(),dummy=new THREE.Object3D();canopyNodes.forEach((box,i)=>{box.getSize(v);box.getCenter(c);dummy.position.copy(c);dummy.position.y-=v.y*.045;dummy.scale.set(v.x*.26,v.y*.28,v.z*.26);dummy.rotation.set(0,i*1.93,0);dummy.updateMatrix();core.setMatrixAt(i,dummy.matrix);});core.castShadow=false;core.receiveShadow=true;scene.add(core);}
for(const a of repeated.values()){if(a.length<3)continue;const first=a[0],inst=new THREE.InstancedMesh(first.geometry,first.material,a.length);inst.castShadow=true;inst.receiveShadow=true;for(let i=0;i<a.length;i++){inst.setMatrixAt(i,a[i].matrixWorld);a[i].visible=false;}inst.instanceMatrix.needsUpdate=true;inst.computeBoundingSphere();scene.add(inst);}
const instanceCounts={}, detail=[];
const distant=model.getObjectByName('BakedMaizLejano');
const tileSize=compact?16:8;
for(const name of protos){
 const proto=model.getObjectByName(name);if(!proto)throw new Error('Missing prototype '+name);
 const mats=new Float32Array(await (await fetch(name+'.bin')).arrayBuffer());if(mats.length!==config.groups[name]*16)throw new Error('Invalid transforms '+name);
 const leafMeshes=[];proto.traverse(o=>{if(o.isMesh)leafMeshes.push(o);});
 const inv=new THREE.Matrix4().copy(proto.matrixWorld).invert(),tmp=new THREE.Matrix4(),local=new THREE.Matrix4();
 if(name!=='BakedPasto'){
  const tiles=new Map();for(let i=0;i<config.groups[name];i++){const off=i*16,key=Math.floor(mats[off+12]/tileSize)+','+Math.floor(mats[off+14]/tileSize);if(!tiles.has(key))tiles.set(key,[]);tiles.get(key).push(i);}
  for(const leaf of leafMeshes){local.multiplyMatrices(inv,leaf.matrixWorld);for(const tile of tiles.values()){const inst=new THREE.InstancedMesh(leaf.geometry,leaf.material,tile.length);for(let j=0;j<tile.length;j++){tmp.fromArray(mats,tile[j]*16).multiply(local);inst.setMatrixAt(j,tmp);const tint=.92+.16*((tile[j]*97)%101)/100;inst.setColorAt(j,new THREE.Color(tint,1.02*tint,.94*tint));}inst.castShadow=name==='BakedMaizCercano';inst.receiveShadow=true;inst.computeBoundingSphere();inst.instanceMatrix.needsUpdate=true;scene.add(inst);
   if(compact&&name==='BakedMaizCercano'){
    let proxy=null;
    if(leaf===leafMeshes[0]&&distant.isMesh){
     proxy=new THREE.InstancedMesh(distant.geometry,distant.material,tile.length);
     for(let j=0;j<tile.length;j++)proxy.setMatrixAt(j,tmp.fromArray(mats,tile[j]*16));
     proxy.receiveShadow=true;scene.add(proxy);
    }
    if(distant.isMesh)detail.push({inst,proxy});
   }}}
 }
 proto.visible=false;instanceCounts[name]=config.groups[name];
}
renderer.shadowMap.needsUpdate=true;
const render=()=>{
 for(const {inst,proxy} of detail){
  inst.visible=camera.position.distanceTo(inst.boundingSphere.center)<36;
  if(proxy)proxy.visible=!inst.visible;
 }
 renderer.render(scene,camera);
};
const choice=key=>{if(!views[key])return;set(...views[key]);render()};document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>choice(b.dataset.view)));
window.setView=choice;window.setCamera=(eye,focus,fov,t=0)=>{wind.value=t;const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};frontDoor.value=Math.PI*.48*ease((t-22.5)/3.0);rearDoor.value=-Math.PI*.48*ease((t-35.5)/2.5);if(film){camera.position.fromArray(eye);camera.fov=fov;camera.updateProjectionMatrix();camera.lookAt(new THREE.Vector3().fromArray(focus));}else set(eye,focus,fov);render();return {...renderer.info.render}};
window.stats=()=>({eye:camera.position.toArray(),gpu,compact,tiles:detail.length,distance:controls.getDistance(),render:{...renderer.info.render},groups:instanceCounts,meshes:count,webgl:renderer.capabilities.isWebGL2});
window.setSize=(w,h)=>{renderer.setPixelRatio(1);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();render();};
window.ready3D=true;status.textContent='Giro libre · rueda/pellizco para zoom · recreación visual, no datos';render();
if(!film){
 let pending=false;
 function schedule(){
  if(pending)return;
  pending=true;
  requestAnimationFrame(t=>{pending=false;wind.value=t*.001;controls.update();render();});
 }
 controls.addEventListener('change',schedule);
 window.addEventListener('resize',schedule);
 renderer.domElement.addEventListener('webglcontextlost',()=>status.textContent='Se interrumpió WebGL. Recargá la vista.');
}
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);if(film)render();});
