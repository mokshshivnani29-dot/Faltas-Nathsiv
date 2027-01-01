/* Nathsiv · Gestión de faltas — con conexión, siempre la última versión; sin conexión, la copia guardada */
const V='nathsiv-faltas-1.1.0',IMG='nathsiv-faltas-fotos-1';
const FILES=['./','index.html','faltas-core.js','data/catalogo.json','manifest.webmanifest','icon-192.png','vendor/pdf.min.js','vendor/pdf.worker.min.js','vendor/xlsx.full.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V&&x!==IMG).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(u.hostname==='api.github.com')return;
  if(/\.(webp|jpg|jpeg|png|wasm|gz)$/.test(u.pathname)){e.respondWith(caches.open(IMG).then(async c=>{const m=await c.match(r);if(m)return m;const n=await fetch(r);if(n.ok)c.put(r,n.clone());return n}));return}
  if(u.origin!==location.origin&&!/catalogo\.json$/.test(u.pathname))return;
  e.respondWith(fetch(r).then(n=>{if(n.ok&&u.origin===location.origin){const cp=n.clone();caches.open(V).then(c=>c.put(r,cp))}return n}).catch(async()=>{const c=await caches.open(V);return (await c.match(r,{ignoreSearch:true}))||(r.mode==='navigate'?c.match('index.html'):Response.error())}))});
