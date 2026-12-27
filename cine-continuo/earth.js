import * as THREE from 'three';
const rr=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
rr.setPixelRatio(1);rr.setSize(innerWidth,innerHeight);rr.outputColorSpace=THREE.SRGBColorSpace;document.body.appendChild(rr.domElement);
const load=async p=>{const t=await new THREE.TextureLoader().loadAsync('earth-zoom/'+p);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;};
const [earth,r0,r1,r2,r3,r4,cloudTex]=await Promise.all(['nasa-earth.jpg','sentinel-2048km.jpg','sentinel-256km.jpg','sentinel-32km.jpg','sentinel-4km.jpg','sentinel-1km.jpg','cloud-map.webp'].map(load));
const lon=-58.78352*Math.PI/180,lat=-27.47423*Math.PI/180,phi=lon+Math.PI;
const normal=new THREE.Vector3(-Math.cos(phi)*Math.cos(lat),Math.sin(lat),Math.sin(phi)*Math.cos(lat));
const right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),normal).normalize();const up=new THREE.Vector3().crossVectors(normal,right).normalize();
const uniforms={tEarth:{value:earth},r0:{value:r0},r1:{value:r1},r2:{value:r2},r3:{value:r3},r4:{value:r4},cloudTex:{value:cloudTex},altitude:{value:2e7},time:{value:0},aspect:{value:innerWidth/innerHeight},nTarget:{value:normal},nRight:{value:right},nUp:{value:up},mercCenter:{value:new THREE.Vector2(6378137*lon,6378137*Math.log(Math.tan(Math.PI/4+lat/2)))}};
const shader=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`
precision highp float; varying vec2 v;
uniform sampler2D tEarth,r0,r1,r2,r3,r4,cloudTex;uniform float altitude,time,aspect;uniform vec3 nTarget,nRight,nUp;uniform vec2 mercCenter;
const float R=6378137.;const float PI=3.141592653589793;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 sampleRegion(vec3 color,sampler2D img,vec2 rel,float span,float alt){vec2 uv=rel/span+.5,b=min(uv,1.-uv);if(alt>span*1.7||min(b.x,b.y)<0.0)return color;float edge=smoothstep(.015,.18,min(b.x,b.y));float w=(1.-smoothstep(span*.60,span*1.7,alt))*edge;return mix(color,texture2D(img,clamp(uv,0.,1.)).rgb,w);}
void main(){
 vec2 p=(v-.5)*2.;p.x*=aspect;float tanf=.466307658;
 vec3 ro=nTarget*(1.+altitude/R);
 vec3 ray=normalize(-nTarget+tanf*(p.x*nRight+p.y*nUp));
 float b=dot(ro,ray),cc=dot(ro,ro)-1.,disc=b*b-cc;
 if(disc<0.) {float star=pow(hash(vec3(floor(v*1800.),0.)),96.)*.27;gl_FragColor=vec4(vec3(star),1.);return;}
 float t=-b-sqrt(max(disc,0.));
 vec3 n=normalize(ro+t*ray);
 float phi=atan(n.z,-n.x);if(phi<0.)phi+=2.*PI;
 float lon=phi-PI,lat=asin(clamp(n.y,-.99995,.99995));
 vec3 color=texture2D(tEarth,vec2(phi/(2.*PI),.5+lat/PI)).rgb;
 vec2 merc=vec2(R*lon,R*log(tan(PI*.25+lat*.5)))-mercCenter;
 color=sampleRegion(color,r0,merc,2048000.,altitude);color=sampleRegion(color,r1,merc,256000.,altitude);color=sampleRegion(color,r2,merc,32000.,altitude);color=sampleRegion(color,r3,merc,4000.,altitude);color=sampleRegion(color,r4,merc,1000.,altitude);
 vec3 sun=normalize(nTarget+nUp*.5-nRight*.15);
 float light=.53+.48*max(0.,dot(n,sun));
 float facing=max(0.,dot(n,-ray));
 float sky=pow(1.-facing,4.)*smoothstep(30000.,2000000.,altitude);
 float a=texture2D(cloudTex,vec2(phi/(2.*PI),.5+lat/PI)).r;
 float cloud=smoothstep(.28,.55,a)*smoothstep(3500.,150000.,altitude)*.70;
 color=mix(color*light,vec3(.78,.85,.92)*light,cloud);
 color=mix(color,vec3(.02,.21,.58),sky*.57);
 // Thin passing cloud makes the final handoff to the reconstructed geometry gradual.
 float cloudPass=1.-smoothstep(250.,1500.,altitude);
 float wispy=texture2D(cloudTex,fract(v*.8+vec2(time*.012,.22))).r;
 color=mix(color,vec3(.80,.85,.87),clamp(cloudPass*(.30+.34*wispy),0.,.72));
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}`});
const scene=new THREE.Scene(),cam=new THREE.Camera();scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),shader));
window.setFlight=(t)=>{const u=Math.max(0,Math.min(1,t));const s=u*u*(3-2*u);uniforms.altitude.value=2e7*Math.exp(Math.log(250/2e7)*s);uniforms.time.value=t*23;rr.render(scene,cam);return uniforms.altitude.value;};
window.setFlight(0);window.readyEarth=true;
