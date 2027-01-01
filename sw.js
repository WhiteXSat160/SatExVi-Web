/* SatExVi offline-first service worker */
const SHELL_CACHE="satexvi-shell-v7";
const DATA_CACHE="satexvi-data-v3";
const SHELL=["./","./index.html","./catalog-worker.js","./manifest.webmanifest","./assets/satexvi-icon.svg"];
const DATA=["./data/satellites.json","./data/quality.json","./data/service_changes.json","./data/change_history.json"];
self.addEventListener("install",event=>event.waitUntil((async()=>{
 const shell=await caches.open(SHELL_CACHE);
 await shell.addAll(SHELL);
 const data=await caches.open(DATA_CACHE);
 // The catalog is required for a useful offline app; auxiliary reports are optional.
 const catalogResponse=await fetch("./data/satellites.json",{cache:"no-store"});
 if(!catalogResponse.ok)throw new Error("Could not download the SatExVi catalog during offline setup");
 await data.put("./data/satellites.json",catalogResponse);
 await Promise.allSettled(["./data/quality.json","./data/service_changes.json","./data/change_history.json"].map(async path=>{
  const response=await fetch(path,{cache:"no-store"});
  if(response.ok)await data.put(path,response);
 }));
 await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith("satexvi-")&&![SHELL_CACHE,DATA_CACHE].includes(k)).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener("fetch",event=>{const req=event.request;if(req.method!=="GET")return;const url=new URL(req.url);if(url.origin!==self.location.origin)return;
 const isData=DATA.some(path=>new URL(path,self.location.href).pathname===url.pathname);
 if(isData){event.respondWith((async()=>{const cache=await caches.open(DATA_CACHE);try{const fresh=await fetch(req);if(fresh.ok){await cache.put(req,fresh.clone());return fresh;}}catch(_){}return (await cache.match(req))||new Response("Offline dataset unavailable",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});})());return;}
 if(req.mode==="navigate"){event.respondWith((async()=>{const cache=await caches.open(SHELL_CACHE);try{const fresh=await fetch(req,{cache:"no-store"});if(fresh.ok){await cache.put(req,fresh.clone());return fresh;}}catch(_){}return (await cache.match(req))||(await cache.match("./index.html"))||new Response("SatExVi is offline and the app shell is not cached yet.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});})());return;}
 event.respondWith((async()=>{const cache=await caches.open(SHELL_CACHE);const hit=await cache.match(req);if(hit)return hit;const fresh=await fetch(req);if(fresh.ok)await cache.put(req,fresh.clone());return fresh;})());
});
self.addEventListener("message",event=>{if(event.data==="SKIP_WAITING")self.skipWaiting();});
