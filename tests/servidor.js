/* Abre la app en el ordenador sin publicarla:  node tests/servidor.js  →  http://localhost:8123 */
const http=require('http'),fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'..'),PORT=+process.env.PORT||8123;
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.wasm':'application/wasm'};
http.createServer((q,r)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
  if(!f.startsWith(ROOT+path.sep)||/[\\/](\.git|privado)([\\/]|$)/.test(f)){r.writeHead(403).end();return}
  fs.readFile(f,(e,b)=>{if(e){r.writeHead(404).end();return}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}).end(b)})}).listen(PORT,'127.0.0.1',()=>console.log('http://localhost:'+PORT));
