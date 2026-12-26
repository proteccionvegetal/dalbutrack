import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {RGBELoader} from 'three/examples/jsm/loaders/RGBELoader.js';
import glb from './site.glb';
import hdr from './sky.hdr';
import wasm from './decoder.wasm';
import wrapper from './decoder-wrapper.txt';
import plan from './geometry.json';
const el=id=>document.getElementById(id),canvas=el('scene'),status=el('estado');
const bytes=b64=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
const blob=(content,type)=>URL.createObjectURL(new Blob([content],{type}));
const mobile=matchMedia('(pointer:coarse)').matches;
let renderer,controls,scene,camera,experimental,ready=false,drawPending=false,activeView='predio',lastAspect=0;
try {
 renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(mobile?1.3:1.5,devicePixelRatio));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.72;renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 scene=new T.Scene();scene.background=new T.Color(0x26382f);
 camera=new T.PerspectiveCamera(43,1,.1,500);
 controls=new OrbitControls(camera,canvas);controls.minDistance=2;controls.maxDistance=340;controls.maxPolarAngle=Math.PI/2-.015;controls.enableDamping=false;
 function draw(){if(drawPending)return;drawPending=true;requestAnimationFrame(()=>{drawPending=false;renderer.render(scene,camera)})}
 function resize(){let box=canvas.getBoundingClientRect();if(box.width<1||box.height<1)return;renderer.setSize(box.width,box.height,false);camera.aspect=box.width/box.height;camera.updateProjectionMatrix();if(Math.abs(lastAspect-camera.aspect)>.04){lastAspect=camera.aspect;if(activeView==='predio'||activeView==='parcelas')view(activeView)}draw()}
 const presets={
  predio:[[38,56,-46],[-10,0,1]],
  parcelas:[[-29,26,-13],[-10,0,9]],
  exterior:[[-15,1.67,4.6],[-3,1.38,9.5]],
  interior:[[-7.22,1.75,4.98],[-7.22,1.0,13]]
 };
 function view(key){activeView=key;const [pos,target]=presets[key];controls.target.set(...target);camera.position.set(...pos);if(key==='predio'||key==='parcelas'){const factor=Math.max(1,1.32/Math.max(.38,camera.aspect));camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)}controls.update();document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===key));draw()}
 for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>view(b.dataset.view);
 controls.addEventListener('change',draw);new ResizeObserver(resize).observe(canvas);view('predio');
 scene.add(new T.HemisphereLight(0xe6f4ff,0x8e8367,.80));const sun=new T.DirectionalLight(0xffdfb0,1.65);sun.position.set(-40,50,-25);sun.target.position.set(-10,0,1);scene.add(sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);Object.assign(sun.shadow.camera,{left:-52,right:52,top:52,bottom:-52,near:.1,far:155});sun.shadow.bias=-.00015;sun.shadow.normalBias=.04;
 const m=new T.LoadingManager();const urls={'draco_wasm_wrapper.js':blob(wrapper,'application/javascript'),'draco_decoder.wasm':blob(bytes(wasm),'application/wasm')};
 m.setURLModifier(url=>urls[url]||url);
 const draco=new DRACOLoader(m).setDecoderConfig({type:'wasm'}).setWorkerLimit(mobile?2:4);
 const gltf=new GLTFLoader(m).setDRACOLoader(draco);
 // The actual GLB is decoded offline. GLB axes: x, y up, z=-original z.
 const foliage=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.72,side:T.DoubleSide,envMapIntensity:.48});
 function plantGeometry(){
  const v=[],c=[],ind=[];
  for(let k=0;k<6;k++){
   const angle=k*Math.PI+Math.sin(k*1.17)*.35,base=.12+k*.112,reach=.33+.21*Math.sin((k+1)*Math.PI/7),wave=.21+.04*Math.sin(k);
   const start=v.length/3;
   for(let j=0;j<=6;j++){
    const t=j/6,w=.056*Math.sin(Math.PI*t)**.75+.002,dist=reach*(.12*t+.88*t*t),y=base+wave*Math.sin(Math.PI*t)+.13*t-.26*t*t;
    for(let off of [-1,0,1]){
     v.push(dist*Math.cos(angle)-off*w*Math.sin(angle),y+Math.abs(off)*.014,dist*Math.sin(angle)+off*w*Math.cos(angle));
     c.push(.06+.04*t,.15+.08*t,.026+.012*t);
    }
    if(j){const p=start+j*3;for(let a=0;a<2;a++)ind.push(p-3+a,p-2+a,p+1+a,p-3+a,p+1+a,p+a)}
   }
  }
  // A low-detail central stalk with four sides; exact plant origins are independent of the visual mesh.
  let a=v.length/3;for(const h of [0,.87])for(let i=0;i<4;i++){const angle=i*Math.PI/2;v.push(.012*Math.cos(angle),h,.012*Math.sin(angle));c.push(.12,.23,.045)}
  for(let i=0;i<4;i++){let j=(i+1)%4;ind.push(a+i,a+j,a+4+j,a+i,a+4+j,a+4+i)}
  let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setAttribute('color',new T.Float32BufferAttribute(c,3));geo.setIndex(ind);geo.computeVertexNormals();return geo;
 }
 let seed=281;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const obj=new T.Object3D(),tint=new T.Color(),plantGeo=plantGeometry();
 function population(positions,lo,hi,spread){
  let inst=new T.InstancedMesh(plantGeo,foliage,positions.length);
  positions.forEach(([x,z],i)=>{obj.position.set(x,0,-z);obj.rotation.set(0,rand()*Math.PI*2,0);obj.scale.set(spread*(.88+rand()*.25),lo+rand()*(hi-lo),spread*(.88+rand()*.25));obj.updateMatrix();inst.setMatrixAt(i,obj.matrix);tint.setRGB(.83+rand()*.17,.87+rand()*.12,.79+rand()*.18);inst.setColorAt(i,tint)});
  inst.instanceMatrix.needsUpdate=true;inst.castShadow=true;inst.receiveShadow=true;scene.add(inst);return inst;
 }
 const front=[],rear=[],positions=[];
 for(const plot of plan.CONTEXT_PLOTS)for(let r=0;r<9;r++)for(let k=0;k<28;k++)(plot.row<=2?front:rear).push([plot.x+(r+.5)*plot.w/9,plot.z+.16+(k+.5)*(plot.l-.32)/28]);
 for(const b of plan.blocks)for(let r=0;r<plan.ROWS;r++)for(let k=0;k<plan.PLANTS;k++)positions.push([b.x-plan.WIDTH/2+plan.ROW_MARGIN+r*plan.ROW_GAP,b.z-plan.LENGTH/2+plan.PLANT_MARGIN+k*plan.POSITION_GAP]);
 if(positions.length!==784)throw Error('Geometría incompatible');
 population(front,1.05,1.30,.6);population(rear,.55,.82,.42);experimental=population(positions,1.05,1.27,.46);
 el('toggle').onclick=()=>{experimental.visible=!experimental.visible;renderer.shadowMap.needsUpdate=true;el('toggle').setAttribute('aria-pressed',String(experimental.visible));el('toggle').textContent=experimental.visible?'Ocultar maíz ilustrativo B1–B4':'Mostrar maíz ilustrativo B1–B4';draw()};
 new RGBELoader().load(blob(bytes(hdr),'application/octet-stream'),texture=>{texture.mapping=T.EquirectangularReflectionMapping;scene.environment=texture;scene.background=texture;scene.backgroundBlurriness=.20;draw()},undefined,()=>{draw()});
 gltf.parse(bytes(glb).buffer,'',result=>{
  scene.add(result.scene);
  result.scene.traverse(x=>{if(x.isMesh){x.receiveShadow=true;x.castShadow=!x.material.transparent;x.material.envMapIntensity=.45;if(x.material.name.includes('Pasto'))x.material.color.setRGB(.48,.72,.30);if(x.material.transparent){x.material.depthWrite=false;x.material.side=T.DoubleSide}}});renderer.shadowMap.needsUpdate=true;
  ready=true;canvas.dataset.model='ready';canvas.dataset.positions=String(positions.length);status.textContent='GLB Draco listo · 784 posiciones del diseño · sin registros reales';draw();
 },e=>{status.textContent='No se pudo abrir el modelo: '+e.message;canvas.dataset.model='error'});
 resize();
}catch(e){status.textContent='Este dispositivo no dispone de WebGL compatible. '+e.message;canvas.dataset.model='error'}
