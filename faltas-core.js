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
/* marcas escritas de varias formas → una sola */
const BRAND_ALIAS={DVCTECH:'DVTECH',RUSELL:'RUSSELL',MX:'MAXELL',SIEMENS:'GIGASET',SIEMENSGIGASET:'GIGASET'};
/* artículos sin marca en el catálogo: la da el prefijo del código */
const PREFIX_BRAND={AL:'ALCATEL',EL:'ELBE',SA:'SAMSUNG',AP:'APPLE',XI:'XIAOMI',GE:'GEMBIRD',HP:'HP',SN:'SONY',JBL:'JBL',BL:'BLAUPUNKT',SI:'GIGASET',VAR:'VARTA',WA:'WAHL',RO:'ROWENTA',AR:'ARIETE',TO:'TOSHIBA',AV:'AVANT',OR:'ORNO',MX:'MAXCOM'};
const prefixOf=c=>{const m=/^([A-Z]{1,4})-/.exec(norm(c));return m?m[1]:''};
function buildIndex(CAT){
  const BY=new Map(),BYCODE=new Map(),BYREF=new Map(),SHORT=new Map(),shortDup=new Set();
  const all=[...(CAT.P||[])];
  all.forEach(p=>BY.set(p.num,p));
  const codesOf=p=>[p.code,...(p.codes||[]),...(p.var||[]).map(v=>v[0])].filter(Boolean);
  const addC=(f,v)=>{if(!f)return;const L=BYCODE.get(f);if(!L)BYCODE.set(f,[v]);else if(!L.some(x=>x.p===v.p))L.push(v)};
  all.forEach(p=>codesOf(p).forEach(c=>addC(flat(c),{p,code:codeFor(p,c)})));
  // código sin el prefijo de marca (PH-HE3550WT → HE3550WT), solo si no hay dudas
  all.forEach(p=>codesOf(p).forEach(c=>{const m=/^[A-Z]{1,4}-(.+)$/.exec(norm(c));if(!m)return;const f=flat(m[1]);if(f.length<5||!/\d/.test(f)||!/[A-Z]/.test(f)&&f.length<7)return;
    if(BYCODE.has(f))return;if(SHORT.has(f)&&SHORT.get(f).p!==p)shortDup.add(f);else if(!SHORT.has(f))SHORT.set(f,{p,code:codeFor(p,c)})}));
  shortDup.forEach(f=>SHORT.delete(f));
  // otros nombres del artículo: si coinciden con una variante concreta, esa variante
  all.forEach(p=>(p.al||[]).forEach(c=>{const f=flat(c);if(f.length>=5&&!BYCODE.has(f)){const s=SHORT.get(f);addC(f,s&&s.p===p?s:{p,code:p.code})}}));
  SHORT.forEach((v,f)=>{if(!BYCODE.has(f))BYCODE.set(f,[v])});
  all.forEach(p=>{const r=String(p.ean||'').replace(/\D/g,'');if(r.length<7)return;const L=BYREF.get(r);if(!L)BYREF.set(r,[p]);else if(!L.includes(p))L.push(p)});
  // marcas: una sola forma de escribir cada una (DV-TECH = DVTECH), la más usada en el catálogo
  const forms=new Map();all.forEach(p=>{const b=norm(p.brand);if(!b||BAD_BRAND.test(b))return;const k=flat(b);if(!forms.has(k))forms.set(k,new Map());const M=forms.get(k);M.set(b,(M.get(b)||0)+1)});
  const canon=b=>{b=norm(b);const k=flat(b);if(BRAND_ALIAS[k])return BRAND_ALIAS[k];const M=forms.get(k);return M?[...M.entries()].sort((x,y)=>y[1]-x[1])[0][0]:b};
  // si falta la marca: prefijo conocido, marca escrita en la descripción o la que tienen casi todos los artículos con ese prefijo
  const pre=new Map();all.forEach(p=>{const b=norm(p.brand),k=prefixOf(p.code);if(!k||!b||BAD_BRAND.test(b))return;if(!pre.has(k))pre.set(k,new Map());const M=pre.get(k),c=canon(b);M.set(c,(M.get(c)||0)+1)});
  const PB=new Map();pre.forEach((M,k)=>{const tot=[...M.values()].reduce((a,b)=>a+b,0);const [b,n]=[...M.entries()].sort((x,y)=>y[1]-x[1])[0];if(n>=3&&n/tot>=.8)PB.set(k,b)});
  const NAMES=new Set([...Object.values(PREFIX_BRAND),'OMRON','DURACELL','ENERGIZER','SIEMENS','NOKIA','LG','BOSCH']);forms.forEach((M,k)=>{if(k.length>=4)NAMES.add(canon([...M.keys()][0]))});
  ['KIDS','ACTIVE','EXPLORE','ELASTICO','MECHERO','ENFERMERA','SWISS'].forEach(x=>NAMES.delete(x));
  const brandIn=txt=>{const w=norm(txt).split(/[^A-Z0-9-]+/).filter(Boolean);for(let i=0;i<w.length;i++){if(NAMES.has(w[i])||NAMES.has(canon(w[i])))return canon(w[i])}return''};
  const guess=(code,txt)=>{const k=prefixOf(code);return PREFIX_BRAND[k]||brandIn(txt)||PB.get(k)||''};
  const brandOf=p=>{if(!p)return'SIN IDENTIFICAR';const b=norm(p.brand);if(b&&!BAD_BRAND.test(b))return canon(b);return guess(p.code,p.desc||p.pd)||'OTRAS MARCAS'};
  // pilas Maxell por su número corto: 315, CR2032, LR44…
  const PILA=new Map();all.forEach(p=>{if(norm(p.brand)!=='MAXELL')return;norm(p.code).split(/\s+/).forEach((w,i)=>{const f=flat(w);if(f&&(i===0||!PILA.has(f)))PILA.set(f,p)})});
  const BYX=new Map();(CAT.X||[]).forEach(p=>{if(!BY.has(p.num))BYX.set(p.num,p)});
  return{CAT,BY,BYX,BYCODE,BYREF,PILA,brandOf,brandIn,canon,guess,codesOf,get:n=>BY.get(n)||BYX.get(n)||null};
}
/* cada modelo conserva su código, aunque varios compartan número de catálogo */
function codeFor(p,c){const f=flat(c);return[p.code,...(p.codes||[]),...(p.var||[]).map(v=>v[0])].find(x=>flat(x)===f)||p.code}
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

/* busca un código del catálogo en trozos seguidos de texto ("PH-HE3550 WT"); ok(j) dice si el trozo j se puede usar */
function findCode(T,IX,ok){
  for(let i=0;i<T.length;i++)for(let k=3;k>=1;k--){if(i+k>T.length)continue;let free=true;for(let j=i;j<i+k;j++)if(!ok(j))free=false;if(!free)continue;
    const f=flat(T.slice(i,i+k).map(t=>t.str).join(''));if(f.length<4||!/[A-Z]/.test(f)||!/\d/.test(f)&&f.length<6)continue;const L=IX.BYCODE.get(f);if(!L)continue;
    let m=L[0],amb=null;if(L.length>1){const nums=T.filter((t,j)=>(j<i||j>=i+k)&&/^\d{1,4}$/.test(t.str)).map(t=>+t.str);const byN=L.find(x=>nums.includes(x.p.num));if(byN)m=byN;else amb=L.map(x=>x.p.num)}
    return{p:m.p,code:m.code,amb,i,k}}
  return null}
const modelLike=s=>/[A-Z]/i.test(s)&&/\d/.test(s)&&flat(s).length>=4&&!isPrice(s)&&!/^\d+(X|UDS?|U)$/i.test(s);
/* tokens: [{str,x}] ya ordenados por x; mode 'order'|'stock'; cols: cabecera detectada (opcional) */
function parseTokens(toks,IX,mode,cols){
  const T=[];toks.forEach(t=>String(t.str).split(/\s+/).filter(Boolean).forEach((s,j,a)=>T.push({str:s,x:t.x+(a.length>1?j*((t.w||0)/a.length):0),cx:t.x,used:false})));
  if(!T.length)return null;
  const hasCol=k=>!!cols&&cols.some(c=>c.k===k);
  const colOf=x=>{if(!cols||!cols.length)return null;const s=[...cols].sort((a,b)=>a.x-b.x);let best=s[0];for(const c of s){if(x>=c.x-14)best=c}return best.k};
  let client=null;if(hasCol('client')){const ct=T.filter(t=>colOf(t.x)==='client');if(ct.length){client=ct.map(t=>t.str).join(' ').toUpperCase();ct.forEach(t=>t.used='client')}}
  let hit=null,how='',own='';const free=j=>T[j].used!=='client';
  // 1) código del catálogo: primero en la columna del modelo; la descripción solo cuenta si no hay columna de modelo escrita
  const inCode=j=>free(j)&&colOf(T[j].cx)==='code';
  const codeCell=hasCol('code')?T.filter((t,j)=>inCode(j)):[];
  let h=null;
  if(codeCell.length){h=findCode(T,IX,inCode);if(!h&&codeCell.some(t=>modelLike(t.str)))own=norm(codeCell.length<=3?codeCell.map(t=>t.str).join(' '):codeCell.find(t=>modelLike(t.str)).str)}
  if(!h)h=findCode(T,IX,own?(j=>free(j)&&colOf(T[j].cx)!=='desc'):free);
  if(h){hit={p:h.p,code:h.code};if(h.amb)hit.amb=h.amb;how='código';for(let j=h.i;j<h.i+h.k;j++)T[j].used=true}
  // 2) referencia interna (8-9 cifras)
  if(!hit)for(const t of T){const r=t.str.replace(/\D/g,'');if(r.length>=7&&r.length<=10&&r===t.str.replace(/[.\s]/g,'')&&IX.BYREF.has(r)){const L=IX.BYREF.get(r),p=L[L.length-1];hit={p,code:p.code};if(L.length>1)hit.amb=L.map(x=>x.num);how='referencia';t.used=true;break}}
  // 3) número de catálogo: columna Nº, «Nº 123», «#123»
  if(!hit){for(let i=0;i<T.length;i++){const t=T[i];let n=null;
      if(/^(N[º°O]?|#|NUM|NUMERO)[.:]?$/i.test(t.str)&&T[i+1]&&/^\d{1,4}$/.test(T[i+1].str)){n=+T[i+1].str;if(IX.BY.has(n)){t.used=T[i+1].used=true}}
      else if(/^(N[º°]|#)\d{1,4}$/i.test(t.str)){n=+t.str.replace(/\D/g,'');if(IX.BY.has(n))t.used=true}
      else if(/^\d{1,4}$/.test(t.str)&&colOf(t.x)==='num'){n=+t.str;if(IX.BY.has(n))t.used=true}
      if(n!=null&&IX.BY.has(n)){const p=IX.BY.get(n);/* modelo escrito distinto del catálogo: se respeta, no se convierte en otro modelo del mismo número */hit={p,code:own||p.code};how='número';break}}}
  if(!hit&&T.some(t=>/^(PAGINA|PAGE|TOTAL|SUBTOTAL|IVA|BASE)$/.test(norm(t.str)))&&!own)return null;
  if(own)codeCell.forEach(t=>t.used=true);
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
    const cl=own||(T.find(t=>t.used!=='client'&&modelLike(t.str))||{}).str;
    if(!cl||q==null)return null;return{key:unkKey(cl),num:null,code:norm(cl),brand:IX.guess(cl,raw),q,raw,how:'sin coincidencia',qflag,client}}
  return{key:keyOf(hit.p.num,hit.code),num:hit.p.num,code:hit.code,q,raw,how,qflag,amb:hit.amb||null,client};
}

/* ------------- artículos escritos a mano: observaciones, mensajes ------------- */
function resolveNote(b,IX){
  const t=norm(b).replace(/[.,;]+$/,'').replace(/^(DE|UDS?|UNIDADES|MODELO|REF)\b\.?\s*/,'').trim();
  const s=t.replace(/\bPILAS?\b/g,' ').replace(/\bBOTON\b/g,' ').replace(/\s+/g,' ').trim();
  const mx=/^([A-Z]{0,3}[ -]?\d{2,4}[A-Z]?)\s*-?\s*(?:MX|MAXELL)\b/.exec(s)||/^(?:MX|MAXELL)\s*-?\s*([A-Z]{0,3}[ -]?\d{2,4})\b/.exec(s);
  if(mx){const p=IX.PILA.get(flat(mx[1]));if(p)return{w:3,num:p.num,code:p.code,key:keyOf(p.num,p.code),how:'código'};return{w:2,num:null,code:mx[1]+' MX',brand:'MAXELL',key:unkKey(mx[1]+'MX'),how:'sin coincidencia'}}
  const T=t.split(/\s+/).filter(Boolean).map(str=>({str}));const h=findCode(T,IX,()=>true);
  if(h)return{w:3,num:h.p.num,code:h.code,key:keyOf(h.p.num,h.code),amb:h.amb,how:'código'};
  const brand=IX.brandIn(t);const ml=T.find(x=>modelLike(x.str));
  const rest=brand?T.filter(x=>IX.canon(x.str)!==brand).map(x=>x.str).join(' '):t;
  if(ml){const c=norm(ml.str);return{w:2,num:null,code:c,brand:brand||IX.guess(c,t),key:unkKey(c),how:'sin coincidencia'}}
  if(brand&&/\d/.test(rest))return{w:2,num:null,code:brand+' '+rest,brand,key:unkKey(brand+rest),how:'sin coincidencia'};
  return null}
/* «50— pila 315mx», «2—-Xl785 Alcatel», «XL785 x 2» → artículo y cantidad */
function parseNote(raw,IX){const s=String(raw).trim();const C=[];
  let m=/^(\d{1,5})\s*(?:uds?\b\.?|unidades\b|unid\b\.?|[x×*](?=[\s\d-]))?\s*[-–—_:=.>→]*\s*([^\s\/%€,].*)$/i.exec(s);if(m)C.push([+m[1],m[2]]);
  m=/^(.+?)(?:\s+[-–—:=x×*]+\s*|\s*[—:=]+[-–—]*\s*)(\d{1,5})\s*(?:uds?|unidades|unid)?\.?$/i.exec(s);if(m)C.push([+m[2],m[1]]);
  let best=null;C.forEach(([q,b])=>{if(!(q>0)||!/[A-Z]/i.test(b))return;const r=resolveNote(b,IX);if(r&&(!best||r.w>best.w))best={...r,q}});
  if(!best)return null;const{w,...o}=best;return{amb:null,qflag:'',...o,raw:s,obs:1}}

/* texto libre de observaciones → artículos por confirmar y notas */
function parseNotes(txt,IX){const o={obs:[],notes:[]};String(txt||'').split(/\n+/).forEach(l=>{l=l.trim();if(!l)return;const n=parseNote(l,IX);if(n)o.obs.push(n);else o.notes.push(l)});return o}

const NOITEM1=/^(CLIENTE|PEDIDO|FECHA|TEL|TLF|TELEFONO|MOVIL|NIF|CIF|DNI|DIRECCION|CALLE|CP|EMAIL|CORREO|NATHSIV|GRACIAS|HORA|ALBARAN|FACTURA|FORMA|PAGO|RESUMEN|REVISION|PRECIO|PRECIOS|SOLO|OBSERVACIONES|NOTA|NOTAS|DESCRIPCION|MODELO|CANTIDAD)$/;
const NOITEM=/^(TOTAL|SUBTOTAL|IVA|PAGINA|PAGE|ARTICULOS|UNIDADES|MODELOS|LINEAS|BULTOS)$/;
/* fila con pinta de artículo que no se ha podido leer. Con cabecera: solo si trae cantidad y modelo en sus columnas */
function looksItem(cells,cols){const w=cells.map(c=>String(c.str)).join(' ').split(/\s+/).filter(x=>flat(x));if(!w.length||NOITEM1.test(flat(w[0]))||w.some(x=>NOITEM.test(flat(x))))return false;
  if(cols&&cols.length){const s=[...cols].sort((a,b)=>a.x-b.x);const kind=x=>{let b=s[0];for(const c of s)if(x>=c.x-14)b=c;return b.k};const K=k=>cells.filter(c=>k.includes(kind(c.x)));
    return K(['qty','stock']).some(c=>qtyVal(String(c.str).split(/\s+/)[0])!=null)&&K(cols.some(c=>c.k==='code')?['code']:['desc','num']).some(c=>flat(c.str).length>=2)}
  const isQ=x=>/^\d{1,4}(X|U|UDS)?$/i.test(x)||/^X\d{1,4}$/i.test(x);
  if(!isQ(w[0])&&!isQ(w[w.length-1]))return false;if(!w.some(x=>/[A-Z]{2,}/i.test(x)&&flat(x).length>=3))return false;
  if(w.some(x=>/^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(x)))return false;return true}
/* texto de un PDF → trozos con posición */
function pdfItems(items,height){return items.filter(x=>x.str&&x.str.trim()).map(x=>{const h=x.height||Math.abs(x.transform[3])||10;return{str:x.str,x:x.transform[4],y:height-x.transform[5]-h,h,w:x.width||0}})}
/* filas de un PDF o de una foto: items [{str,x,y,h,w}] de una página → filas agrupadas por altura */
function rowsFromItems(items){
  const it=items.filter(i=>String(i.str).trim()).sort((a,b)=>a.y-b.y||a.x-b.x);const rows=[];
  for(const i of it){const tol=Math.max(3,(i.h||10)*.45);let r=rows.length?rows[rows.length-1]:null;if(!r||i.y-r.y0>tol){r={y0:i.y,items:[]};rows.push(r)}r.items.push(i)}
  rows.forEach(r=>r.items.sort((a,b)=>a.x-b.x));return rows;
}
/* recorre las filas de un documento: tabla, observaciones y lo que no se entiende */
function reader(IX,mode){const o={lines:[],obs:[],notes:[],skip:[],cols:false};let cols=null,inObs=false;
  return{o,row(cells,sep){const txt=cells.map(c=>c.str).join(' ').trim();
      if(mode==='order'){const ob=/^OBSERVACION(?:ES)?\b\s*(?:\([^)]*\))?\s*[:.-]?\s*(.*)$/i.exec(txt);if(ob&&!headerOf(cells)){inObs=true;if(!ob[1])return;return this.note(ob[1])}}
      const h=headerOf(cells);if(h){cols=h;inObs=false;if(!o.cols)o.skip.length=0;/* lo anterior a la tabla es el membrete */o.cols=true;return}
      if(inObs)return this.note(txt);
      const L=parseTokens(cells,IX,mode,cols);if(L)o.lines.push(L);else if(looksItem(cells,cols))o.skip.push(cells.map(c=>c.str).join(sep))},
    note(t){if(/^NATHSIV TRADE|P[AÁ]GINA \d+ DE \d+|^PEDIDO\b.*(USO INTERNO|\d{2}\/\d{2}\/\d{4})/i.test(t))return;const n=parseNote(t,IX);if(n)o.obs.push(n);else if(/[A-Z0-9]/i.test(t))o.notes.push(t)}}}
/* lee todas las filas de un documento (páginas de items) */
function parseItemPages(pages,IX,mode){const R=reader(IX,mode),text=[];
  pages.forEach(items=>rowsFromItems(items).forEach(r=>{const cells=r.items.map(i=>({str:i.str,x:i.x,w:i.w}));text.push(cells.map(c=>c.str).join(' '));R.row(cells,' ')}));
  return{...R.o,text:text.join('\n')}}
/* hoja de cálculo: filas de celdas */
function parseSheet(aoa,IX,mode){const R=reader(IX,mode),text=[];
  aoa.forEach(row=>{const cells=(row||[]).map((v,i)=>({str:v==null?'':String(v).trim(),x:i*100})).filter(c=>c.str!=='');if(!cells.length)return;text.push(cells.map(c=>c.str).join(' ; '));R.row(cells,' · ')});
  return{...R.o,text:text.join('\n')}}
/* texto pegado (WhatsApp, correo): cada línea se lee normal; una línea solo de números se lee como «nº cantidad nº cantidad…» */
function parseText(txt,IX,mode){const lines=[];const bad=[];
  String(txt).split(/\n+/).forEach(row=>{const r=row.trim();if(!r)return;
    if(/^[\d\s,;.\-xX×*]+$/.test(r)){const n=r.replace(/[xX×*]/g,' ').split(/[\s,;.\-]+/).filter(Boolean).map(Number);
      for(let i=0;i<n.length;i+=2){const p=IX.BY.get(n[i]);if(p)lines.push({key:keyOf(p.num,p.code),num:p.num,code:p.code,q:n[i+1]!=null?n[i+1]:(mode==='order'?1:null),raw:n[i]+(n[i+1]!=null?' '+n[i+1]:''),how:'número',qflag:n[i+1]==null?'supuesta':''});else bad.push(String(n[i]))}return}
    const N=parseNote(r,IX),P=parseTokens([{str:r,x:0,w:r.length*6}],IX,mode,null);
    const L=N&&(!P||P.num==null||/[—–]|\b(MX|MAXELL)\b|\dMX\b/i.test(r)&&N.num!=null)?{...N,obs:undefined}:P;if(L)lines.push(L);else if(/\d/.test(r))bad.push(r)});
  return{lines,bad,skip:[],obs:[],notes:[]};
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
function mergeLines(lines,mode){const M=new Map();lines.forEach(l=>{const k=l.key;if(!M.has(k)){M.set(k,{...l,n:1,vals:[l.q]});return}const x=M.get(k);x.n++;x.vals.push(l.q);x.q=x.q==null&&l.q==null?null:(x.q||0)+(l.q||0);if(l.qflag)x.qflag=x.qflag||l.qflag});
  return[...M.values()].map(x=>{if(x.n>1)x.dup=x.vals;delete x.vals;delete x.n;return x})}

/* ---------------------------- sesiones ---------------------------- */
function newSession(name,wk,id){const now=Date.now();wk=wk||mondayOf(now);return{id:id||uid(),name:name||weekName(wk),wk,created:now,upd:now,orders:{},stock:{at:0,src:[],items:{}},items:{},extra:{},carry:{},del:0}}
const weekName=wk=>'Semana del '+fdate(wk);
function mondayOf(t){const d=new Date(t);const w=(d.getDay()+6)%7;d.setHours(0,0,0,0);d.setDate(d.getDate()-w);return d.getTime()}
const pad=n=>String(n).padStart(2,'0');
function fdate(t){const d=new Date(t);return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()}
/* lunes de la semana de una sesión (las antiguas no lo guardaban: se saca del nombre o de la fecha de creación) */
function weekOf(S){if(S.wk)return S.wk;const m=/^Semana del (\d{2})\/(\d{2})\/(\d{4})/.exec(S.name||'');return mondayOf(m?new Date(+m[3],m[2]-1,+m[1]).getTime():S.created||Date.now())}
function rename(S,name){name=String(name||'').trim();if(!name)return false;S.name=name;S.nameAt=Math.max(Date.now(),(S.nameAt||0)+1);S.upd=Date.now();return true}
function fpOrder(client,lines){return hash(flat(client)+'|'+lines.filter(l=>l.q>0).map(l=>l.key+':'+l.q).sort().join(','))}
const packLine=l=>({key:l.key,num:l.num,code:l.code,q:l.q,raw:l.raw||'',how:l.how||'',...(l.brand?{brand:l.brand}:{}),...(l.obs?{obs:1}:{})});
/* pedido de la semana que corresponde a este documento (mismo origen, número, archivo o contenido) */
function findOrder(S,o,fp){const live=Object.values(S.orders).filter(x=>!x.del);
  return o.src&&live.find(x=>x.src===o.src)||o.no&&live.find(x=>x.no===o.no)||o.fh&&live.find(x=>x.fh===o.fh)||fp&&live.find(x=>x.fp===fp)||null}
/* añade o actualiza un pedido sin duplicar: mismo origen o mismo número → se actualiza; mismo contenido → se ignora */
function addOrder(S,o){
  const now=Date.now();const lines=mergeLines(o.lines.filter(l=>l.q>0)).map(packLine);
  const fp=fpOrder(o.client||'',lines);const ex=findOrder(S,o,fp);
  if(ex){if(ex.fp===fp&&(!o.rev||ex.rev===o.rev)){return{r:'igual',o:ex}}
    Object.assign(ex,{client:o.client||ex.client,lines,fp,rev:o.rev||ex.rev,no:o.no||ex.no,src:o.src||ex.src,fh:o.fh||ex.fh,file:o.file||ex.file,at:now,upd:now});S.upd=now;return{r:'actualizado',o:ex}}
  const id=uid();S.orders[id]={id,client:o.client||'SIN CLIENTE',no:o.no||null,src:o.src||null,fh:o.fh||null,rev:o.rev||null,file:o.file||null,from:o.from||'archivo',lines,fp,off:0,at:now,upd:now,del:0};S.upd=now;return{r:'nuevo',o:S.orders[id]};
}
/* stock. opt.full: inventario completo → lo que no aparece tiene stock cero. Si no, solo cambia lo leído y el resto sigue como estaba.
   opt.unread: modelos que aparecen sin cantidad legible → siguen siendo «desconocido», nunca cero */
function setStock(S,lines,src,opt={}){const now=Date.now();const full=!!opt.full;const items=full?{}:{...S.stock.items};const unread=full?{}:{...(S.stock.unread||{})};
  (opt.unread||[]).forEach(k=>{if(!items[k])unread[k]=1});
  mergeLines(lines,'stock').forEach(l=>{if(l.q==null){unread[l.key]=1;return}delete unread[l.key];items[l.key]={q:l.q,code:l.code,num:l.num,raw:l.raw||'',at:now}});
  S.stock={at:now,src:full?[src]:[...(S.stock.src||[]),src],items,unread,full:full||!!S.stock.full};S.upd=now;return S.stock}
function setFull(S,on){S.stock.full=!!on;S.stock.at=Date.now();S.upd=S.stock.at}

/* ------------------------------ compras ------------------------------
   Cada compra es una anotación {id,b:lote,q,at}. Lo pendiente = lo que falta − lo comprado − lo pasado a otra semana. */
function live(st){if(!st)return[];if(st.buys)return st.buys.filter(b=>!b.del&&b.q>0);/* datos de la versión 1.0 */
  const L=[];if(+st.prev>0)L.push({id:'v1a',b:'v1a',q:+st.prev,at:0});if(st.s&&st.s!=='pend'&&+st.qb>0)L.push({id:'v1b',b:'v1b',q:+st.qb,at:st.at||0});return L}
const sumq=L=>L.reduce((a,b)=>a+(+b.q||0),0);
const movedOf=st=>Object.values(st&&st.mv||{}).reduce((a,b)=>a+(+b||0),0);
/* prepara el artículo para escribir en él (convierte los datos de la versión 1.0) */
function item(S,key){const st=S.items[key]=S.items[key]||{};if(!st.buys){const prev=+st.prev||0;st.buys=live(st);if(st.s==='rec')st.rec=1;if(st.man!=null&&st.man!==''){st.man=+st.man+prev;if(st.mb!=null)st.mb=+st.mb+prev}delete st.prev;delete st.qb;delete st.s}return st}
const touch=(S,st)=>{st.at=Math.max(Date.now(),(st.at||0)+1);S.upd=st.at};
const posInt=v=>{const n=Math.round(+v);return n>0?n:0};
function buy(S,key,q,batch){q=posInt(q);if(!q)return null;const st=item(S,key);const id=uid();st.buys.push({id,b:batch||id,q,at:Date.now()});delete st.rec;touch(S,st);return batch||id}
/* compra de toda una marca o proveedor: todo lo pendiente, en un solo lote que se puede deshacer */
function buyAll(S,items){const batch=uid();let n=0,u=0;items.forEach(i=>{if(i.pend>0){buy(S,i.key,i.pend,batch);n++;u+=i.pend}});return n?{batch,n,u}:null}
function undoBatch(S,batch){let n=0;Object.keys(S.items).forEach(k=>{const L=live(S.items[k]).filter(b=>b.b===batch);if(!L.length)return;const st=item(S,k);st.buys.forEach(b=>{if(b.b===batch)b.del=1});delete st.rec;touch(S,st);n++});return n}
function undoLast(S,key){const L=live(S.items[key]);if(!L.length)return 0;const last=L[L.length-1],st=item(S,key);st.buys.find(b=>b.id===last.id).del=1;delete st.rec;touch(S,st);return last.q}
function setRec(S,key,on){const st=item(S,key);if(on)st.rec=1;else delete st.rec;touch(S,st)}
/* lo recibido ya está contado en el stock nuevo: deja de restar como compra */
function absorbReceived(S){let n=0;Object.keys(S.items).forEach(k=>{const o=S.items[k];if(!(o.rec||o.s==='rec')||!live(o).length)return;const st=item(S,k);st.buys.forEach(b=>b.del=1);delete st.rec;touch(S,st);n++});return n}
/* cantidad pendiente puesta a mano (val) en lugar de la calculada */
function setManual(S,key,val,calc){const st=item(S,key);if(val===''||val==null){delete st.man;delete st.mb}else{st.man=posInt(val)+sumq(live(st))+movedOf(st);st.mb=calc}touch(S,st)}
function setStockManual(S,key,val){const st=item(S,key);if(val===''||val==null)delete st.stock;else st.stock=posInt(val);touch(S,st)}
function setNote(S,key,v){const st=item(S,key);st.note=v;touch(S,st)}
/* falta añadida a mano: se suma a lo que falte, sin descontar stock */
function addExtra(S,l){const q=posInt(l.q);if(!q)return null;S.extra=S.extra||{};const x=S.extra[l.key]||{q:0};S.extra[l.key]={key:l.key,num:l.num,code:l.code,...(l.brand?{brand:l.brand}:{}),raw:l.raw||'',q:(+x.q||0)+q,at:Math.max(Date.now(),(x.at||0)+1)};S.upd=Date.now();return S.extra[l.key]}
function dropExtra(S,key){const x=(S.extra||{})[key];if(x){x.q=0;x.at=Math.max(Date.now(),x.at+1);S.upd=x.at}}

/* ------------------------------ cálculo ------------------------------ */
function compute(S,IX){
  const D=new Map();const getP=n=>IX.get?IX.get(n):IX.BY.get(n);
  const at=l=>{if(!D.has(l.key))D.set(l.key,{key:l.key,num:l.num,code:l.code,raw:l.raw,brand:l.brand||'',dem:0,extra:0,carry:0,cl:[]});const d=D.get(l.key);if(!d.brand&&l.brand)d.brand=l.brand;return d};
  Object.values(S.orders).forEach(o=>{if(o.del||o.off)return;o.lines.forEach(l=>{if(!(l.q>0))return;
    const d=at(l);d.dem+=l.q;const c=d.cl.find(c=>flat(c.client)===flat(o.client));if(c){c.q+=l.q;c.n++}else d.cl.push({id:o.id,client:o.client,q:l.q,n:1})})});
  /* lo que viene de otra semana: si allí no se sabía el stock, aquí se vuelve a comparar con el stock; si se sabía, ya es lo que falta */
  Object.values(S.carry||{}).forEach(c=>{if(!(c.q>0))return;const d=at(c);if(c.unk)d.dem+=c.q;else d.carry+=c.q;d.cl.push({client:'De '+(c.fromName||'otra semana'),q:c.q,n:1,carry:1})});
  Object.values(S.extra||{}).forEach(x=>{if(x.q>0)at(x).extra+=x.q});
  const SI=S.stock.items||{},codes=new Set(Object.values(SI).map(v=>flat(v.code)));const unread=S.stock.unread||{};
  const out=[];
  D.forEach(d=>{const p=d.num!=null?getP(d.num):null;const st=S.items[d.key]||{};
    const manualStock=st.stock!=null&&st.stock!=='';const sdoc=SI[d.key];
    /* dudoso: el stock trae el mismo código con otro número, o el código común de varias variantes → desconocido, no cero */
    const group=codes.has(flat(d.code))||p&&flat(p.code)!==flat(d.code)&&SI[keyOf(p.num,p.code)]&&!(p.codes||[]).some(c=>flat(c)===flat(p.code));
    let stock=null,stockSrc=null;
    if(manualStock){stock=+st.stock;stockSrc='manual'}else if(sdoc){stock=+sdoc.q;stockSrc='doc'}else if(S.stock.full&&S.stock.at&&!unread[d.key]&&!group){stock=0;stockSrc='full'}
    const conf=stock!=null;const L=live(st),bought=sumq(L),moved=movedOf(st);
    const calc=Math.max(0,d.dem-(conf?stock:0))+d.carry+d.extra;
    const manual=st.man!=null&&st.man!=='';const v1=!st.buys&&+st.prev>0?+st.prev:0;const need=manual?+st.man+v1:calc;
    const pend=Math.max(0,need-bought-moved);const rec=bought>0&&!!(st.rec||!st.buys&&st.s==='rec');
    const it={key:d.key,num:d.num,code:d.code,p,brand:p?IX.brandOf(p):d.brand?IX.canon(d.brand):(IX.guess(d.code,d.raw)||'SIN IDENTIFICAR'),desc:p?(p.desc||p.pd||''):(flat(d.raw)!==flat(d.code)?d.raw||'':''),ref:p?String(p.ean||''):'',
      dem:d.dem,extra:d.extra,carry:d.carry,stock,conf,stockSrc,calc,need,bought,moved,pend,manual,rec,note:st.note||'',
      cl:d.cl.sort((a,b)=>b.q-a.q||String(a.client).localeCompare(b.client)),alerts:[]};
    it.state=pend>0?'pend':bought>0?(rec?'rec':'comp'):moved>0?'mov':'ok';
    if(manual&&st.mb!=null&&+st.mb+v1!==calc)it.alerts.push({t:'calc',v:Math.max(0,calc-bought-moved)});
    if(bought>need)it.alerts.push({t:'sobra',v:bought-need});
    out.push(it)});
  out.sort((a,b)=>a.brand.localeCompare(b.brand)||String(a.code).localeCompare(String(b.code),'es',{numeric:true}));
  const act=Object.values(S.orders).filter(o=>!o.del&&!o.off);
  const sum={orders:act.length,clients:new Set(act.map(o=>flat(o.client))).size,products:out.length,dem:0,pendItems:0,pendUnits:0,compItems:0,compUnits:0,recItems:0,okItems:0,movItems:0,unkItems:0,alerts:0};
  out.forEach(i=>{sum.dem+=i.dem;if(i.pend>0){sum.pendItems++;sum.pendUnits+=i.pend;if(!i.conf)sum.unkItems++}
    if(i.bought>0){if(i.rec)sum.recItems++;else{sum.compItems++;sum.compUnits+=i.bought}}
    if(i.state==='ok')sum.okItems++;if(i.moved>0)sum.movItems++;if(i.alerts.length)sum.alerts++});
  return{items:out,sum};
}
/* grupos de la lista: por marca o por proveedor habitual */
const NOPROV='SIN PROVEEDOR';
const provOf=(prov,brand)=>{const x=(prov||{})[flat(brand)];return x&&x.n||''};
function setProv(ST,brand,name){ST.prov=ST.prov||{};const k=flat(brand),o=ST.prov[k];ST.prov[k]={n:String(name||'').trim().toUpperCase(),at:Math.max(Date.now(),(o&&o.at||0)+1)}}
function groupItems(items,by,prov){const M=new Map();items.forEach(i=>{const n=by==='prov'?provOf(prov,i.brand)||NOPROV:i.brand;if(!M.has(n))M.set(n,{name:n,items:[],models:0,units:0});const g=M.get(n);g.items.push(i);if(i.pend>0){g.models++;g.units+=i.pend}});
  const last=n=>n===NOPROV||n==='SIN IDENTIFICAR'||n==='OTRAS MARCAS'?1:0;return[...M.values()].sort((a,b)=>last(a.name)-last(b.name)||a.name.localeCompare(b.name))}
/* mensaje de WhatsApp: solo modelo y cantidad pendiente */
function shareText(items){return items.filter(i=>i.pend>0).map(i=>`${i.code} x ${i.pend}`).join('\n')}

/* ------------------- pasar lo pendiente a la semana siguiente ------------------- */
function nextWeek(S,now){const d=new Date(weekOf(S));d.setDate(d.getDate()+7);return Math.max(d.getTime(),mondayOf(now||Date.now()))}
/* semana de destino: la que ya exista para ese lunes o una nueva (con id fijo, para que dos dispositivos no creen dos) */
function targetWeek(ST,S,now){const wk=nextWeek(S,now);const ex=Object.values(ST.sessions).filter(x=>!x.del&&x.id!==S.id&&weekOf(x)===wk).sort((a,b)=>(b.created||0)-(a.created||0))[0];if(ex)return{S:ex,isNew:false};
  const d=new Date(wk),id='w'+d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());return{S:newSession(null,wk,ST.sessions[id]?null:id),isNew:true}}
function movePending(A,B,IX){let n=0,u=0;B.carry=B.carry||{};compute(A,IX).items.forEach(i=>{if(!(i.pend>0))return;const st=item(A,i.key);st.mv=st.mv||{};st.mv[B.id]=(+st.mv[B.id]||0)+i.pend;touch(A,st);
    const id=A.id+'|'+i.key,o=B.carry[id];B.carry[id]={key:i.key,num:i.num,code:i.code,brand:i.p?'':i.brand,raw:i.desc,q:st.mv[B.id],unk:!i.conf&&!i.manual&&!i.extra&&!i.carry?1:0,from:A.id,fromName:A.name,at:Math.max(Date.now(),(o&&o.at||0)+1)};
    if(i.note&&!(B.items[i.key]||{}).note)setNote(B,i.key,i.note);n++;u+=i.pend});if(n)B.upd=Date.now();return{n,u}}
/* deshace el traspaso A→B, o todos los que fueron a B si se borra esa semana */
function unmove(ST,idB,idA){const B=ST.sessions[idB];Object.values(ST.sessions).forEach(A=>{if(A.id===idB||idA&&A.id!==idA)return;Object.keys(A.items||{}).forEach(k=>{if(A.items[k].mv&&A.items[k].mv[idB]){const st=item(A,k);delete st.mv[idB];touch(A,st)}});
    if(B)Object.values(B.carry||{}).forEach(c=>{if(c.from===A.id&&c.q){c.q=0;c.at=Math.max(Date.now(),c.at+1)}})});if(B)B.upd=Date.now()}

/* --------------- fusión entre dispositivos (gana lo más reciente) --------------- */
function mergeMap(a,b,ts){const o={};new Set([...Object.keys(a||{}),...Object.keys(b||{})]).forEach(k=>{const x=(a||{})[k],y=(b||{})[k];o[k]=!x?y:!y?x:((x[ts]||0)>=(y[ts]||0)?x:y)});return o}
function mergeSession(a,b){if(!a)return b;if(!b)return a;
  const base=(a.upd||0)>=(b.upd||0)?a:b;const o={...base,orders:mergeMap(a.orders,b.orders,'upd'),items:mergeMap(a.items,b.items,'at'),extra:mergeMap(a.extra,b.extra,'at'),carry:mergeMap(a.carry,b.carry,'at')};
  // el nombre tiene su propia fecha: un cambio posterior en la otra pantalla no lo deshace
  const nm=(a.nameAt||0)===(b.nameAt||0)?base:(a.nameAt||0)>(b.nameAt||0)?a:b;o.name=nm.name;if(nm.nameAt)o.nameAt=nm.nameAt;
  // compras hechas a la vez en dos dispositivos: se conservan todas
  Object.keys(o.items).forEach(k=>{const x=(a.items||{})[k],y=(b.items||{})[k];if(!x||!y||!x.buys||!y.buys)return;const M=new Map();[...x.buys,...y.buys].forEach(z=>{const e=M.get(z.id);M.set(z.id,e&&e.del?e:z)});o.items[k]={...o.items[k],buys:[...M.values()].sort((p,q)=>p.at-q.at||(p.id<q.id?-1:1))}});
  o.stock=((a.stock||{}).at||0)>=((b.stock||{}).at||0)?a.stock:b.stock;o.upd=Math.max(a.upd||0,b.upd||0);return o}
function mergeStore(a,b){const out={sessions:{},prov:mergeMap(a.prov,b.prov,'at'),at:Math.max(a.at||0,b.at||0)};new Set([...Object.keys(a.sessions||{}),...Object.keys(b.sessions||{})]).forEach(id=>out.sessions[id]=mergeSession((a.sessions||{})[id],(b.sessions||{})[id]));return out}
/* texto igual para datos iguales, sin depender del orden: evita guardar en la nube cuando nada ha cambiado */
const stable=v=>Array.isArray(v)?'['+v.map(stable).join()+']':v&&typeof v==='object'?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join()+'}':JSON.stringify(v);
/* vuelca src en dst sin cambiar el objeto: lo que está abierto en pantalla sigue apuntando a los datos buenos */
function adopt(dst,src){if(dst===src)return dst;const ords=dst.orders||{};Object.keys(dst).forEach(k=>{if(!(k in src))delete dst[k]});Object.assign(dst,src);
  if(src.orders){dst.orders={};Object.keys(src.orders).forEach(id=>{const o=ords[id],n=src.orders[id];if(o&&o!==n){Object.keys(o).forEach(k=>{if(!(k in n))delete o[k]});Object.assign(o,n);dst.orders[id]=o}else dst.orders[id]=n})}return dst}
function adoptStore(ST,m){Object.keys(m.sessions).forEach(id=>{if(ST.sessions[id])adopt(ST.sessions[id],m.sessions[id]);else ST.sessions[id]=m.sessions[id]});ST.prov=m.prov||{};ST.at=Math.max(ST.at||0,m.at||0)}

return{parseText,parseNote,parseNotes,norm,flat,uid,hash,buildIndex,keyOf,unkKey,parseTokens,rowsFromItems,pdfItems,parseItemPages,parseSheet,headerOf,orderMeta,mergeLines,
  newSession,weekOf,weekName,rename,packLine,findOrder,addOrder,setStock,setFull,compute,live,buy,buyAll,undoBatch,undoLast,setRec,absorbReceived,setManual,setStockManual,setNote,addExtra,dropExtra,
  provOf,setProv,groupItems,shareText,NOPROV,targetWeek,movePending,unmove,mergeSession,mergeStore,adoptStore,stable,fdate,mondayOf,fpOrder};
});
