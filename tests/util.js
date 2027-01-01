/* Apoyo de las pruebas: el mismo catálogo y el mismo lector de PDF que usa la aplicación */
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');
const FC=require('../faltas-core.js');
const pdfjs=require('../vendor/pdf.min.js');pdfjs.GlobalWorkerOptions.workerSrc=path.join(ROOT,'vendor','pdf.worker.min.js');
const IX=FC.buildIndex(JSON.parse(fs.readFileSync(path.join(ROOT,'data','catalogo.json'),'utf8')));
/* Los pedidos reales llevan nombres de clientes: viven en tests/privado/, que no se sube a GitHub */
const DIR=process.env.FALTAS_PDF||path.join(__dirname,'privado');
async function readPdf(file){const doc=await pdfjs.getDocument({data:new Uint8Array(fs.readFileSync(file)),verbosity:0}).promise;const pages=[];
  for(let i=1;i<=doc.numPages;i++){const pg=await doc.getPage(i);pages.push(FC.pdfItems((await pg.getTextContent()).items,pg.getViewport({scale:1}).height))}
  await doc.destroy();const r=FC.parseItemPages(pages,IX,'order');
  const text=pages.map(p=>FC.rowsFromItems(p).map(r=>r.items.map(i=>i.str).join(' ')).join('\n')).join('\n');
  return{...r,...FC.orderMeta(text,path.basename(file)),fh:FC.hash(text)}}
const hayPedidos=fs.existsSync(path.join(DIR,'esperado.json'));
let all=null;
function pedidos(){return all||(all=(async()=>{const o={};for(const f of fs.readdirSync(DIR).filter(f=>/\.pdf$/i.test(f))){const d=await readPdf(path.join(DIR,f));o[d.no]=d}return o})())}
const esperado=()=>JSON.parse(fs.readFileSync(path.join(DIR,'esperado.json'),'utf8'));
const lista=s=>s?s.split(',').map(x=>{const m=/^(\d+) (.+)$/.exec(x);return{q:+m[1],code:m[2]}}):[];
/* línea de pedido a partir de un código del catálogo */
const linea=(code,q)=>{const r=FC.parseTokens([{str:q+' '+code,x:0,w:60}],IX,'order',null);if(!r||r.code!==code)throw new Error('código de prueba no reconocido: '+code);return r};
const semana=(...peds)=>{const S=FC.newSession('Prueba');peds.forEach((p,i)=>FC.addOrder(S,{client:'CLIENTE '+(i+1),no:'P-'+(i+1),lines:p.map(([c,q])=>linea(c,q))}));return S};
const it=(S,code)=>FC.compute(S,IX).items.find(i=>i.code===code);
module.exports={FC,IX,ROOT,hayPedidos,pedidos,esperado,lista,linea,semana,it};
