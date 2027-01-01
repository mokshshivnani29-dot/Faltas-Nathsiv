/* =====================================================================
   Nathsiv · Gestión de faltas — motor de cálculo y lectura de documentos
   (sin interfaz: lo usan faltas.html y las pruebas automáticas)
   ===================================================================== */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.FC=factory()})(this,function(){
'use strict';
const norm=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
const flat=s=>norm(s).replace(/[^A-Z0-9]/g,'');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function hash(str){let a=0x811c9dc5,b=0x1b873593;str=String(str);for(let i=0;i<str.length;i++){const c=str.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,2246822519)}return (a>>>0).toString(36)+(b>>>0).toString(36)}

/* ---------------------------- catálogo ---------------------------- */
const BAD_BRAND=/^(ENTRADA EN|SIN MARCA|MANDOS$)/;
function buildIndex(CAT){
  const BY=new Map(),BYCODE=new Map(),BYREF=new Map(),SHORT=new Map(),refDup=new Set(),shortDup=new Set();
  const all=[...(CAT.P||[])];
  all.forEach(p=>BY.set(p.num,p));
  const codesOf=p=>[p.code,...(p.codes||[]),...(p.var||[]).map(v=>v[0])].filter(Boolean);
  const addC=(f,v)=>{if(!f)return;const L=BYCODE.get(f);if(!L)BYCODE.set(f,[v]);else if(!L.some(x=>x.p===v.p))L.push(v)};
  all.forEach(p=>codesOf(p).forEach(c=>addC(flat(c),{p,code:codeFor(p,c)})));
  all.forEach(p=>(p.al||[]).forEach(c=>{const f=flat(c);if(f.length>=5&&!BYCODE.has(f))addC(f,{p,code:p.code})}));
  // código sin el prefijo de marca (PH-HE3550WT → HE3550WT), solo si no hay dudas
  all.forEach(p=>codesOf(p).forEach(c=>{const m=/^[A-Z]{1,4}-(.+)$/.exec(norm(c));if(!m)return;const f=flat(m[1]);if(f.length<5||!/\d/.test(f)||!/[A-Z]/.test(f)&&f.length<7)return;
    if(BYCODE.has(f))return;if(SHORT.has(f)&&SHORT.get(f).p!==p)shortDup.add(f);else SHORT.set(f,{p,code:codeFor(p,c)})}));
  shortDup.forEach(f=>SHORT.delete(f));SHORT.forEach((v,f)=>{if(!BYCODE.has(f))BYCODE.set(f,[v])});
  all.forEach(p=>{const r=String(p.ean||'').replace(/\D/g,'');if(r.length<7)return;const L=BYREF.get(r);if(!L)BYREF.set(r,[p]);else if(!L.includes(p))L.push(p)});
  // marca: la del catálogo; si falta, la que tienen casi todos los artículos con el mismo prefijo de código
  const pre=new Map();all.forEach(p=>{const b=(p.brand||'').trim().toUpperCase();const m=/^([A-Z]{1,4})-/.exec(norm(p.code));if(!m||!b||BAD_BRAND.test(b))return;const k=m[1];if(!pre.has(k))pre.set(k,new Map());const M=pre.get(k);M.set(b,(M.get(b)||0)+1)});
  const PB=new Map();pre.forEach((M,k)=>{const tot=[...M.values()].reduce((a,b)=>a+b,0);const [b,n]=[...M.entries()].sort((x,y)=>y[1]-x[1])[0];if(n>=3&&n/tot>=.8)PB.set(k,b)});
  const brandOf=p=>{if(!p)return'SIN IDENTIFICAR';const b=(p.brand||'').trim().toUpperCase();if(b&&!BAD_BRAND.test(b))return b;const m=/^([A-Z]{1,4})-/.exec(norm(p.code));if(m&&PB.has(m[1]))return PB.get(m[1]);return'OTRAS MARCAS'};
  const BYX=new Map();(CAT.X||[]).forEach(p=>{if(!BY.has(p.num))BYX.set(p.num,p)});
  return{CAT,BY,BYX,BYCODE,BYREF,brandOf,codesOf,get:n=>BY.get(n)||BYX.get(n)||null};
}
function codeFor(p,c){const f=flat(c);const v=[p.code,...(p.var||[]).map(v=>v[0])].find(x=>flat(x)===f);return v||p.code}
const keyOf=(num,code)=>num+'|'+code;
const unkKey=raw=>'x:'+flat(raw).slice(0,40);

/* ------------------- lectura de una línea de texto ------------------- */
const HDR={
  qty:/^(CANT|CANTIDAD|CANTIDADES|UDS|UNIDADES|UNID|UNDS|QTY|PIEZAS|PZS|PEDIDO|PEDIDAS|SOLICITADO)$/,
  stock:/^(STOCK|EXISTENCIAS|EXIST|DISPONIBLE|DISPONIBLES|DISP|ALMACEN|INVENTARIO|QUEDAN|HAY|EXISTENCIA)$/,
  code:/^(MODELO|MODELOS|CODIGO|COD|REF|REFERENCIA|ARTICULO|SKU|MODEL|PRODUCTO)$/,
  num:/^(N|NO|NUM|NUMERO|NCAT|NOCAT|CAT|CATALOGO)$/,
  desc:/^(DESCRIPCION|DESCRIPCIO|DENOMINACION|NOMBRE|CONCEPTO)$/,
  price:/^(PRECIO|PVP|IMPORTE|TOTAL|EUR|COSTE|PRECIOS)$/,
  client:/^(CLIENTE|CLIENTES|TIENDA|COMERCIO|ESTABLECIMIENTO)$/
};
function hdrKind(s){const f=flat(s.replace(/º/g,'O'));for(const k of ['stock','qty','code','num','desc','price','client'])if(HDR[k].test(f))return k;return null}
/* fila de cabecera: al menos dos títulos distintos y uno de ellos de cantidad/stock o modelo */
function headerOf(cells){const cols=[];const seen=new Set();
  cells.forEach((c,i)=>{const words=String(c.str).split(/\s+/).filter(Boolean);let k=null;for(const w of words){k=hdrKind(w);if(k)break}
    if(!k&&/N[º°O]\s*CAT/i.test(c.str))k='num';if(k){cols.push({k,x:c.x,i});seen.add(k)}});
  if(seen.size>=2&&(seen.has('qty')||seen.has('stock'))&&(seen.has('code')||seen.has('num')||seen.has('desc')))return cols;return null}

const isPrice=s=>/^\d{1,6}[.,]\d{1,2}$/.test(s)||/^\d+[.,]\d{2}€$/.test(s);
function qtyVal(s){s=norm(s).replace(/\s+/g,'');let m=/^(\d{1,5})(X|U|UD|UDS|UN|UNID|UNIDADES|PCS|PZ|PZS)?$/.exec(s);if(m)return+m[1];m=/^X(\d{1,5})$/.exec(s);if(m)return+m[1];m=/^(UDS|CANT|QTY)[:=]?(\d{1,5})$/.exec(s);if(m)return+m[2];return null}

/* tokens: [{str,x}] ya ordenados por x; mode 'order'|'stock'; cols: cabecera detectada (opcional) */
function parseTokens(toks,IX,mode,cols){
  const T=[];toks.forEach(t=>String(t.str).split(/\s+/).filter(Boolean).forEach((s,j,a)=>T.push({str:s,x:t.x+(a.length>1?j*((t.w||0)/a.length):0),used:false})));
  if(!T.length)return null;
  if(T.some(t=>/^(P[AÁ]GINA|PAGE|TOTAL|SUBTOTAL|IVA|BASE)$/i.test(norm(t.str))))return null;
  const colOf=x=>{if(!cols||!cols.length)return null;const s=[...cols].sort((a,b)=>a.x-b.x);let best=s[0];for(const c of s){if(x>=c.x-14)best=c}return best.k};
  let client=null;if(cols&&cols.some(c=>c.k==='client')){const ct=T.filter(t=>colOf(t.x)==='client');if(ct.length){client=ct.map(t=>t.str).join(' ').toUpperCase();ct.forEach(t=>t.used='client')}}
  let hit=null,how='';
  // 1) código del catálogo (hasta 3 trozos seguidos: "PH-HE3550 WT")
  for(let i=0;i<T.length&&!hit;i++){for(let k=3;k>=1;k--){if(i+k>T.length)continue;const raw=T.slice(i,i+k).map(t=>t.str).join('');const f=flat(raw);
    if(f.length<4||!/[A-Z]/.test(f)||!/\d/.test(f)&&f.length<6)continue;const L=IX.BYCODE.get(f);if(L){let m=L[0],amb=false;
      if(L.length>1){const nums=T.filter((t,j)=>(j<i||j>=i+k)&&/^\d{1,4}$/.test(t.str)).map(t=>+t.str);const byN=L.find(x=>nums.includes(x.p.num));if(byN)m=byN;else amb=L.map(x=>x.p.num)}
      hit={...m};how='código';if(amb)hit.amb=amb;for(let j=i;j<i+k;j++)T[j].used=true;break}}}
  // 2) referencia interna (8-9 cifras)
  if(!hit)for(const t of T){const r=t.str.replace(/\D/g,'');if(r.length>=7&&r.length<=10&&r===t.str.replace(/[.\s]/g,'')&&IX.BYREF.has(r)){const L=IX.BYREF.get(r),p=L[L.length-1];hit={p,code:p.code};if(L.length>1)hit.amb=L.map(x=>x.num);how='referencia';t.used=true;break}}
  // 3) número de catálogo: columna Nº, «Nº 123», «#123»
  if(!hit){for(let i=0;i<T.length;i++){const t=T[i];let n=null;
      if(/^(N[º°O]?|#|NUM|NUMERO)[.:]?$/i.test(t.str)&&T[i+1]&&/^\d{1,4}$/.test(T[i+1].str)){n=+T[i+1].str;if(IX.BY.has(n)){t.used=T[i+1].used=true}}
      else if(/^(N[º°]|#)\d{1,4}$/i.test(t.str)){n=+t.str.replace(/\D/g,'');if(IX.BY.has(n))t.used=true}
      else if(/^\d{1,4}$/.test(t.str)&&colOf(t.x)==='num'){n=+t.str;if(IX.BY.has(n))t.used=true}
      if(n!=null&&IX.BY.has(n)){const p=IX.BY.get(n);hit={p,code:p.code};how='número';break}}}
  // si la fila trae también el número de catálogo del mismo artículo, no es una cantidad
  if(hit)T.forEach(t=>{if(!t.used&&/^\d{1,4}$/.test(t.str)&&+t.str===hit.p.num&&(colOf(t.x)==='num'||!cols))t.used='num'});
  // candidatos a cantidad
  const C=[];T.forEach((t,i)=>{if(t.used)return;const prev=T[i-1]?norm(T[i-1].str):'';if(/^CAJA/.test(prev))return;if(isPrice(t.str)||/€/.test(t.str))return;
    if(T[i+1]&&/^€$/.test(T[i+1].str))return;const v=qtyVal(t.str);if(v==null)return;const c=colOf(t.x);if(c==='price'||c==='num'||c==='desc'||c==='code')return;C.push({v,i,x:t.x,c,mark:/[XU]/i.test(t.str)})});
  let q=null,qflag='';
  const want=mode==='stock'?['stock','qty']:['qty'];
  if(cols&&cols.length){for(const w of want){const c=C.find(c=>c.c===w);if(c){q=c.v;break}}if(q==null&&C.length===1&&!C[0].c)q=C[0].v}
  if(q==null&&C.length){const mk=C.find(c=>c.mark);if(mk)q=mk.v;else if(mode==='stock'){q=C[C.length-1].v;if(C.length>1)qflag='varias'}
    else{const hi=hit?T.findIndex(t=>t.used===true):-1;const before=C.filter(c=>c.i<hi);q=(before.length?before[0]:C[0]).v;if(C.length>1)qflag='varias'}}
  if(q==null&&mode==='order'&&hit&&how!=='número'){q=1;qflag='supuesta'}
  if(q==null&&hit&&how==='número')return null;
  const raw=T.map(t=>t.str).join(' ');
  if(!hit){// línea con pinta de artículo pero sin coincidencia en el catálogo
    const codeLike=T.find(t=>t.used!=='client'&&!isPrice(t.str)&&/[A-Z]/i.test(t.str)&&/\d/.test(t.str)&&flat(t.str).length>=4&&!/^\d+(X|UDS?|U)$/i.test(t.str));
    if(!codeLike||q==null)return null;return{key:unkKey(codeLike.str),num:null,code:norm(codeLike.str),q,raw,how:'sin coincidencia',qflag,client}}
  return{key:keyOf(hit.p.num,hit.code),num:hit.p.num,code:hit.code,q,raw,how,qflag,amb:hit.amb||null,client};
}

const NOITEM=/^(CLIENTE|PEDIDO|FECHA|TEL|TELEFONO|MOVIL|NIF|CIF|DNI|DIRECCION|CALLE|CP|EMAIL|CORREO|TOTAL|SUBTOTAL|IVA|BASE|PAGINA|PAGE|NATHSIV|GRACIAS|HORA|ALBARAN|FACTURA|FORMA|PAGO|ARTICULOS|UNIDADES|MODELOS|LINEAS|BULTOS|RESUMEN)$/;
function looksItem(cells){const w=cells.map(c=>String(c.str)).join(' ').split(/\s+/).filter(Boolean);if(w.some(x=>NOITEM.test(flat(x))))return false;
  const hasQ=w.some(x=>/^\d{1,4}(X|U|UDS)?$/i.test(x)||/^X\d{1,4}$/i.test(x));const hasA=w.some(x=>/[A-Z]{2,}/i.test(x)&&flat(x).length>=3);if(!hasQ||!hasA)return false;
  if(w.some(x=>/^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(x)))return false;return true}
/* filas de un PDF o de una foto: items [{str,x,y,h,w}] de una página → filas agrupadas por altura */
function rowsFromItems(items){
  const it=items.filter(i=>String(i.str).trim()).sort((a,b)=>a.y-b.y||a.x-b.x);const rows=[];
  for(const i of it){const tol=Math.max(3,(i.h||10)*.45);let r=rows.length?rows[rows.length-1]:null;if(!r||i.y-r.y0>tol){r={y0:i.y,items:[]};rows.push(r)}r.items.push(i)}
  rows.forEach(r=>r.items.sort((a,b)=>a.x-b.x));return rows;
}
/* lee todas las filas de un documento (páginas de items) */
function parseItemPages(pages,IX,mode){
  const lines=[];let cols=null;const text=[];const skip=[];
  pages.forEach(items=>{const rows=rowsFromItems(items);rows.forEach(r=>{const cells=r.items.map(i=>({str:i.str,x:i.x,w:i.w}));text.push(cells.map(c=>c.str).join(' '));
    const h=headerOf(cells);if(h){cols=h;return}const L=parseTokens(cells,IX,mode,cols);if(L)lines.push(L);else if(looksItem(cells))skip.push(cells.map(c=>c.str).join(' '))})});
  return{lines,text:text.join('\n'),cols:!!cols,skip};
}
/* hoja de cálculo: filas de celdas */
function parseSheet(aoa,IX,mode){
  const lines=[];let cols=null;const text=[];const skip=[];
  aoa.forEach(row=>{const cells=(row||[]).map((v,i)=>({str:v==null?'':String(v).trim(),x:i*100})).filter(c=>c.str!=='');if(!cells.length)return;text.push(cells.map(c=>c.str).join(' ; '));
    const h=headerOf(cells);if(h){cols=h.map(c=>({...c,x:c.x}));return}
    // en Excel cada celda es un token entero: no se parte por espacios salvo descripción
    const L=parseTokens(cells,IX,mode,cols);if(L)lines.push(L);else if(looksItem(cells))skip.push(cells.map(c=>c.str).join(' · '))});
  return{lines,text:text.join('\n'),cols:!!cols,skip};
}
/* texto pegado (WhatsApp, correo): cada línea se lee normal; una línea solo de números se lee como «nº cantidad nº cantidad…» */
function parseText(txt,IX,mode){const lines=[];const bad=[];const skip=bad;
  String(txt).split(/\n+/).forEach(row=>{const r=row.trim();if(!r)return;
    if(/^[\d\s,;.\-xX×*]+$/.test(r)){const n=r.replace(/[xX×*]/g,' ').split(/[\s,;.\-]+/).filter(Boolean).map(Number);
      for(let i=0;i<n.length;i+=2){const p=IX.BY.get(n[i]);if(p)lines.push({key:keyOf(p.num,p.code),num:p.num,code:p.code,q:n[i+1]!=null?n[i+1]:(mode==='order'?1:null),raw:n[i]+(n[i+1]!=null?' '+n[i+1]:''),how:'número',qflag:n[i+1]==null?'supuesta':''});else bad.push(String(n[i]))}return}
    const L=parseTokens([{str:r,x:0,w:r.length*6}],IX,mode,null);if(L)lines.push(L);else if(/\d/.test(r))bad.push(r)});
  return{lines,bad,skip:[]};
}
function genericName(fn){const b=norm(String(fn).replace(/\.[a-z0-9]{2,5}$/i,'')).replace(/[_]+/g,' ').trim();
  const r=b.replace(/^(IMG|IMAGE|IMAGEN|FOTO|FOTOS|PHOTO|SCAN|ESCANEO|ESCANEADO|WHATSAPP( IMAGE)?|PXL|DSC|CAPTURA( DE PANTALLA)?|SCREENSHOT|DOCUMENTO|DOC|ARCHIVO|FILE|PEDIDO|PEDIDOS|NUEVO|SIN TITULO)\b/,'').replace(/\b(PEDIDO|OFICINA|CLIENTE|IVA|AT|A LAS)\b/g,'').replace(/[\d\s.:\-()]+/g,'');return r.length<2}
/* datos de cabecera de un pedido (nuestros PDF de Pedidos y otros) */
function orderMeta(text,fname){
  const t=String(text);let no=null,client=null;
  for(const m of t.matchAll(/(?:PEDIDO|ALBAR[AÁ]N|PRESUPUESTO)\s*(?:N[º°]\.?\s*)?[:#]?\s*([A-Z0-9][A-Z0-9\/-]{3,})/gi)){if(/\d/.test(m[1])&&/[A-Z]/i.test(m[1])||/^\d{4,}$/.test(m[1])){no=m[1].toUpperCase();break}}
  const lines=t.split('\n').map(s=>s.trim());const i=lines.findIndex(s=>/^CLIENTE\s*:?\s*$/i.test(s));
  if(i>=0&&lines[i+1])client=lines[i+1];else{const c=/CLIENTE\s*:\s*([^\n]{3,60})/i.exec(t);if(c)client=c[1].trim()}
  if(client)client=client.replace(/\s{2,}.*$/,'').trim();
  if(!client&&fname&&!genericName(fname)){client=String(fname).replace(/\.[a-z0-9]{2,5}$/i,'').replace(/[_]+/g,' ').replace(/\b(PEDIDO|OFICINA|CLIENTE|IVA)\b/gi,'').replace(/NT-\d{6}-[A-Z]{3}-\d{3}/i,'').replace(/\s{2,}/g,' ').trim()||null}
  return{no,client:client?client.toUpperCase():null};
}
/* une líneas repetidas del mismo artículo dentro de un documento */
function mergeLines(lines,mode){const M=new Map();lines.forEach(l=>{const k=l.key;if(!M.has(k)){M.set(k,{...l,n:1,vals:[l.q]});return}const x=M.get(k);x.n++;x.vals.push(l.q);x.q=(x.q||0)+(l.q||0);if(l.qflag)x.qflag=x.qflag||l.qflag});
  return[...M.values()].map(x=>{if(x.n>1)x.dup=x.vals;delete x.vals;delete x.n;return x})}

/* ---------------------------- sesiones ---------------------------- */
function newSession(name){const now=Date.now();return{id:uid(),name:name||('Semana del '+fdate(mondayOf(now))),created:now,upd:now,orders:{},stock:{at:0,src:[],items:{}},items:{},del:0}}
function mondayOf(t){const d=new Date(t);const w=(d.getDay()+6)%7;d.setHours(0,0,0,0);d.setDate(d.getDate()-w);return d.getTime()}
const pad=n=>String(n).padStart(2,'0');
function fdate(t){const d=new Date(t);return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()}
function fpOrder(client,lines){return hash(flat(client)+'|'+lines.filter(l=>l.q>0).map(l=>l.key+':'+l.q).sort().join(','))}
/* añade o actualiza un pedido sin duplicar: mismo origen o mismo número → se actualiza; mismo contenido → se ignora */
function addOrder(S,o){
  const now=Date.now();const lines=mergeLines(o.lines.filter(l=>l.q>0)).map(l=>({key:l.key,num:l.num,code:l.code,q:l.q,raw:l.raw||'',how:l.how||''}));
  const fp=fpOrder(o.client||'',lines);const live=Object.values(S.orders).filter(x=>!x.del);
  let ex=null;
  if(o.src)ex=live.find(x=>x.src&&x.src===o.src);
  if(!ex&&o.no)ex=live.find(x=>x.no&&x.no===o.no);
  if(!ex&&o.fh)ex=live.find(x=>x.fh&&x.fh===o.fh);
  if(!ex)ex=live.find(x=>x.fp===fp);
  if(ex){if(ex.fp===fp&&(!o.rev||ex.rev===o.rev)){return{r:'igual',o:ex}}
    Object.assign(ex,{client:o.client||ex.client,lines,fp,rev:o.rev||ex.rev,no:o.no||ex.no,src:o.src||ex.src,fh:o.fh||ex.fh,file:o.file||ex.file,at:now,upd:now});S.upd=now;return{r:'actualizado',o:ex}}
  const id=uid();S.orders[id]={id,client:o.client||'SIN CLIENTE',no:o.no||null,src:o.src||null,fh:o.fh||null,rev:o.rev||null,file:o.file||null,from:o.from||'archivo',lines,fp,off:0,at:now,upd:now,del:0};S.upd=now;return{r:'nuevo',o:S.orders[id]};
}
/* stock: reemplazar todo o actualizar solo lo leído */
function setStock(S,lines,src,replace){const now=Date.now();const items=replace?{}:{...S.stock.items};
  mergeLines(lines,'stock').forEach(l=>{if(l.q==null)return;items[l.key]={q:l.q,code:l.code,num:l.num,raw:l.raw||'',at:now}});
  S.stock={at:now,src:replace?[src]:[...(S.stock.src||[]),src],items};S.upd=now;return S.stock}

/* ------------------------------ cálculo ------------------------------ */
function compute(S,IX){
  const D=new Map();const getP=n=>IX.get?IX.get(n):IX.BY.get(n);
  Object.values(S.orders).forEach(o=>{if(o.del||o.off)return;o.lines.forEach(l=>{if(!(l.q>0))return;
    if(!D.has(l.key))D.set(l.key,{key:l.key,num:l.num,code:l.code,raw:l.raw,dem:0,cl:[]});const d=D.get(l.key);d.dem+=l.q;const c=d.cl.find(c=>flat(c.client)===flat(o.client));if(c){c.q+=l.q;c.n++}else d.cl.push({id:o.id,client:o.client,q:l.q,n:1})})});
  const out=[];
  D.forEach(d=>{const p=d.num!=null?getP(d.num):null;const st=S.items[d.key]||{};
    const sdoc=S.stock.items[d.key];const manualStock=st.stock!=null&&st.stock!=='';
    const stock=manualStock?+st.stock:sdoc?+sdoc.q:null;const conf=stock!=null;
    const prev=+st.prev||0;/* unidades ya compradas en una compra anterior de esta semana */
    const falta=Math.max(0,(conf?Math.max(0,d.dem-stock):d.dem)-prev);
    const manual=st.man!=null&&st.man!=='';const buy=manual?Math.max(0,+st.man):falta;
    const state=st.s||'pend';
    const it={key:d.key,num:d.num,code:d.code,p,brand:p?IX.brandOf(p):'SIN IDENTIFICAR',desc:p?(p.desc||p.pd||''):d.raw,ref:p?String(p.ean||''):'',
      dem:d.dem,stock,conf,stockSrc:manualStock?'manual':sdoc?'doc':null,falta,buy,prev,manual,state,note:st.note||'',qb:st.qb!=null?+st.qb:null,
      cl:d.cl.sort((a,b)=>b.q-a.q||String(a.client).localeCompare(b.client)),alerts:[]};
    if(manual&&st.mb!=null&&+st.mb!==falta)it.alerts.push({t:'calc',v:falta,was:+st.mb});
    if((state==='comp'||state==='rec')&&it.qb!=null&&buy>it.qb)it.alerts.push({t:'mas',v:buy-it.qb});
    if((state==='comp'||state==='rec')&&buy===0)it.alerts.push({t:'sobra'});
    it.group=!conf?'rev':(buy>0||state!=='pend'||manual)?'buy':'ok';
    out.push(it)});
  out.sort((a,b)=>a.brand.localeCompare(b.brand)||String(a.code).localeCompare(String(b.code)));
  const sum={orders:Object.values(S.orders).filter(o=>!o.del&&!o.off).length,clients:new Set(Object.values(S.orders).filter(o=>!o.del&&!o.off).map(o=>flat(o.client))).size,
    products:out.length,dem:0,buyItems:0,buyUnits:0,pendItems:0,pendUnits:0,compItems:0,compUnits:0,recItems:0,okItems:0,revItems:0,revUnits:0,alerts:0,brands:{}};
  out.forEach(it=>{sum.dem+=it.dem;const B=sum.brands[it.brand]=sum.brands[it.brand]||{items:0,units:0,pend:0,pendUnits:0,done:0,rev:0};
    if(it.alerts.length)sum.alerts++;
    if(it.group==='ok'){sum.okItems++;return}
    if(it.group==='rev'){sum.revItems++;sum.revUnits+=it.buy;B.rev++}
    if(it.buy>0||it.state!=='pend'){sum.buyItems++;sum.buyUnits+=it.buy;B.items++;B.units+=it.buy}
    const extra=it.alerts.find(a=>a.t==='mas');
    if(it.state==='pend'&&it.buy>0){sum.pendItems++;sum.pendUnits+=it.buy;B.pend++;B.pendUnits+=it.buy}
    else if(extra){sum.pendItems++;sum.pendUnits+=extra.v;B.pend++;B.pendUnits+=extra.v}
    if(it.state==='comp'){sum.compItems++;sum.compUnits+=it.qb!=null?it.qb:it.buy}
    if(it.state==='rec'){sum.recItems++;B.done++}});
  return{items:out,sum};
}
/* cambio de estado: al marcar comprado se guarda cuánto se compró */
function setState(S,key,state,buyNow){const st=S.items[key]=S.items[key]||{};st.s=state;if(state==='pend')delete st.qb;else if(st.qb==null||state==='comp')st.qb=buyNow;st.at=Date.now();S.upd=st.at}
/* lo comprado pasa a «ya comprado antes» y el artículo vuelve a pendiente con lo que falte */
function reopen(S,key){const st=S.items[key]=S.items[key]||{};st.prev=(+st.prev||0)+(+st.qb||0);delete st.qb;delete st.man;delete st.mb;st.s='pend';st.at=Date.now();S.upd=st.at}
function setManual(S,key,val,faltaNow){const st=S.items[key]=S.items[key]||{};if(val===''||val==null){delete st.man;delete st.mb}else{st.man=Math.max(0,Math.round(+val));st.mb=faltaNow}st.at=Date.now();S.upd=st.at}
function setStockManual(S,key,val){const st=S.items[key]=S.items[key]||{};if(val===''||val==null)delete st.stock;else st.stock=Math.max(0,Math.round(+val));st.at=Date.now();S.upd=st.at}

/* --------------- fusión entre dispositivos (gana lo más reciente) --------------- */
function mergeSession(a,b){if(!a)return b;if(!b)return a;
  const base=(a.upd||0)>=(b.upd||0)?a:b,other=base===a?b:a;const o={...base,orders:{},items:{}};
  new Set([...Object.keys(a.orders||{}),...Object.keys(b.orders||{})]).forEach(id=>{const x=(a.orders||{})[id],y=(b.orders||{})[id];o.orders[id]=!x?y:!y?x:((x.upd||0)>=(y.upd||0)?x:y)});
  new Set([...Object.keys(a.items||{}),...Object.keys(b.items||{})]).forEach(k=>{const x=(a.items||{})[k],y=(b.items||{})[k];o.items[k]=!x?y:!y?x:((x.at||0)>=(y.at||0)?x:y)});
  o.stock=((a.stock||{}).at||0)>=((b.stock||{}).at||0)?a.stock:b.stock;o.upd=Math.max(a.upd||0,b.upd||0);return o}
function mergeStore(a,b){const out={sessions:{},at:Math.max(a.at||0,b.at||0)};new Set([...Object.keys(a.sessions||{}),...Object.keys(b.sessions||{})]).forEach(id=>out.sessions[id]=mergeSession((a.sessions||{})[id],(b.sessions||{})[id]));return out}

/* texto para enviar a un proveedor */
function brandText(brand,items,sessName){const L=items.filter(i=>i.brand===brand&&i.buy>0&&i.state==='pend');
  return `${brand} · ${sessName}\n`+L.map(i=>`${i.buy} x ${i.code}${i.desc?' — '+i.desc:''}${i.ref?' (ref. '+i.ref+')':''}`).join('\n')+`\nTotal: ${L.reduce((a,i)=>a+i.buy,0)} uds en ${L.length} modelos`}

return{parseText,norm,flat,uid,hash,buildIndex,keyOf,unkKey,parseTokens,rowsFromItems,parseItemPages,parseSheet,headerOf,orderMeta,mergeLines,
  newSession,addOrder,setStock,compute,setState,reopen,setManual,setStockManual,mergeSession,mergeStore,brandText,fdate,mondayOf,fpOrder};
});
