/* Scope is device-diagnostics only; never cache REDLINE or authenticated responses. */
const CACHE='bc-device-diagnostics-v3';
const assets=['./index.html','./manifest.webmanifest','./icon.svg','../blackcell-device-diagnostics.js?v=20261211-2'].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(assets))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('bc-device-diagnostics-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!assets.includes(e.request.url))return;e.respondWith(fetch(e.request).catch(()=>caches.open(CACHE).then(c=>c.match(e.request))))});