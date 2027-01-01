/* Lectura de los cuatro pedidos reales */
const test=require('node:test'),A=require('node:assert/strict');
const{FC,IX,hayPedidos,pedidos,esperado,lista}=require('./util.js');
if(!hayPedidos){test('pedidos reales',{skip:'faltan los PDF y esperado.json en tests/privado/ (no se suben a GitHub)'},()=>{});return}
const E=esperado();const par=L=>L.map(l=>l.q+' '+l.code).sort();
const corto=l=>({q:l.q,code:/^\d{3} SR/.test(l.code)?l.code.slice(0,3):l.code});
const semana4=async(obs)=>{const P=await pedidos(),S=FC.newSession('4 pedidos');Object.values(P).forEach(d=>FC.addOrder(S,{...d,lines:obs?[...d.lines,...d.obs]:d.lines}));return S};

test('se leen los cuatro pedidos',async()=>A.deepEqual(Object.keys(await pedidos()).sort(),Object.keys(E).sort()));
for(const no of Object.keys(E)){
  test(no+': cliente, modelos y cantidades exactos',async()=>{const d=(await pedidos())[no];A.equal(d.client,E[no].cliente);A.deepEqual(par(d.lines),par(lista(E[no].tabla)))});
  test(no+': observaciones exactas y separadas de la tabla',async()=>{const d=(await pedidos())[no];A.deepEqual(par(d.obs.map(corto)),par(lista(E[no].obs)));A.ok(d.lines.every(l=>!l.obs))});
  test(no+': ni encabezados ni descripciones pendientes de revisión',async()=>{const d=(await pedidos())[no];A.deepEqual(d.skip,[]);A.deepEqual(d.notes,[]);A.ok(d.lines.every(l=>l.num!=null&&!l.qflag&&!l.amb))});
}
test('total de las tablas: 116 modelos y 434 unidades',async()=>{const s=FC.compute(await semana4(),IX).sum;A.equal(s.products,116);A.equal(s.dem,434);A.equal(s.pendItems,116);A.equal(s.pendUnits,434)});
test('con las observaciones confirmadas: 135 modelos y 2.557 unidades',async()=>{const s=FC.compute(await semana4(true),IX).sum;A.equal(s.products,135);A.equal(s.pendUnits,434+2121+2)});
test('mismo número de catálogo, modelos distintos',async()=>{const I=FC.compute(await semana4(),IX).items;
  for(const c of['DV-DV772','DV-DV773','CD-DQ541-1R','CD-DQ541-2R','CD-DQ541-8R']){const x=I.filter(i=>i.code===c);A.equal(x.length,1,c);A.equal(x[0].dem,3,c)}
  A.equal(I.find(i=>i.code==='DV-DV772').num,I.find(i=>i.code==='DV-DV773').num)});
test('marcas unificadas y reconocidas',async()=>{const I=FC.compute(await semana4(true),IX).items;const b=c=>I.find(i=>i.code.startsWith(c)).brand;
  A.equal(b('AL-XL685'),'ALCATEL');A.equal(b('XL785'),'ALCATEL');A.equal(b('EL-AU889TV'),'ELBE');A.equal(b('EL-CR932'),'ELBE');A.equal(b('SI-E290'),'GIGASET');A.equal(b('OMRON M3'),'OMRON');
  A.equal(I.filter(i=>i.brand==='MAXELL').length,17);A.deepEqual([...new Set(I.filter(i=>/^DV-/.test(i.code)).map(i=>i.brand))],['DVTECH']);
  A.equal(I.filter(i=>/SIN IDENT|OTRAS/.test(i.brand)).length,0)});
test('agrupación por marca: los grupos suman el total',async()=>{const C=FC.compute(await semana4(),IX),G=FC.groupItems(C.items,'marca',{});A.equal(G.reduce((a,g)=>a+g.models,0),116);A.equal(G.reduce((a,g)=>a+g.units,0),434);
  const g=G.find(g=>g.name==='CASIO');A.equal(g.models,43+3+1)});
test('pedidos repetidos: no se duplican',async()=>{const P=await pedidos(),S=await semana4();for(const d of Object.values(P))A.equal(FC.addOrder(S,d).r,'igual');A.equal(FC.compute(S,IX).sum.dem,434)});
test('pedido repetido con observaciones ya confirmadas: se reconocen',async()=>{const P=await pedidos(),S=await semana4(true);const d=Object.values(P).find(d=>d.obs.length>5);const ex=FC.findOrder(S,d);
  A.equal(d.obs.every(o=>ex.lines.some(l=>l.obs&&l.key===o.key)),true);A.equal(FC.addOrder(S,{...d,lines:[...d.lines,...d.obs]}).r,'igual')});
test('volver a subir un pedido leído con la versión 1.0 separa las variantes',async()=>{const P=await pedidos(),S=FC.newSession('v1');const d=Object.values(P).find(d=>d.lines.length===55);
  const viejo=d.lines.map(l=>({...l,code:IX.BY.get(l.num).code,key:FC.keyOf(l.num,IX.BY.get(l.num).code)}));FC.addOrder(S,{...d,lines:viejo});A.equal(FC.compute(S,IX).sum.products,52);
  A.equal(FC.addOrder(S,d).r,'actualizado');A.equal(FC.compute(S,IX).sum.products,55);A.equal(FC.compute(S,IX).sum.dem,230)});
