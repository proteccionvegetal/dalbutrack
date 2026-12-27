'use strict';
const root=self.registration.scope;
const prefix='dalbutrack-hub:'+root+':';
const cache=prefix+'v64';
const urls=['./','./index.html','./dalbutrack-hub.css?v=13','./perfil-hub.js?v=1','./dalbutrack-hub.js?v=62','./sesion-dispositivo.js?v=1','./ver-clave.js?v=1','./ver-clave.css?v=1','./dalbutrack.webmanifest','./dalbutrack-192.png','./dalbutrack-512.png'].map(x=>new URL(x,root).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(urls.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET'||r.headers.has('authorization'))return;
 const u=new URL(r.url);const nav=r.mode==='navigate'&&(u.origin+u.pathname===root||u.origin+u.pathname===root+'index.html');
 // Only immutable, public prerender assets are cached on demand; never cache records or requests with authorization.
 const renderAsset=u.origin===new URL(root).origin&&u.pathname.startsWith(root.replace(u.origin,'')+'referencias/prerender/')&&/^(?:0[1-7]-[A-Za-z-]+|B[1-4]-Detalle|Orbita-(?:0[0-9]|1[01]))-(movil|4k)\.webp$/.test(u.pathname.split('/').pop())&&u.search==='?v=2';
 if(renderAsset){e.respondWith(caches.open(cache).then(async c=>{const hit=await c.match(r);if(hit)return hit;const response=await fetch(r);if(response.ok&&response.type==='basic')await c.put(r,response.clone());return response}));return}
 if(!nav&&!urls.includes(u.href))return;
 e.respondWith(fetch(r).catch(async()=>{const c=await caches.open(cache);return await c.match(nav?root:r)||Response.error();}));
});
