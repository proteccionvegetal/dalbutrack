'use strict';
const root=self.registration.scope;
const prefix='dalbutrack-hub:'+root+':';
const cache=prefix+'v17';
const urls=['./','./index.html','./dalbutrack-hub.css?v=8','./apariencia.css?v=2','./apariencia.js?v=2','./perfil-hub.js?v=1','./dalbutrack-hub.js?v=16','./sesion-dispositivo.js?v=1','./ver-clave.js?v=1','./ver-clave.css?v=1','./dalbutrack.webmanifest','./dalbutrack-192.png','./dalbutrack-512.png'].map(x=>new URL(x,root).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(urls.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET'||r.headers.has('authorization'))return;
 const u=new URL(r.url);const nav=r.mode==='navigate'&&(u.origin+u.pathname===root||u.origin+u.pathname===root+'index.html');
 if(!nav&&!urls.includes(u.href))return;
 e.respondWith(fetch(r).catch(async()=>{const c=await caches.open(cache);return await c.match(nav?root:r)||Response.error();}));
});
