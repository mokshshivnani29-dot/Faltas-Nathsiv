/* Stock, compras, semanas y sincronización (datos inventados) */
const test=require('node:test'),A=require('node:assert/strict');
const{FC,IX,linea,semana,it}=require('./util.js');
const X='SD-4122',Y='SD-4124',Z='DV-DV307';const clon=x=>JSON.parse(JSON.stringify(x));
const stock=(...L)=>L.map(([c,q])=>({...linea(c,1),q}));

test('stock suficiente, parcial, cero y desconocido',()=>{const S=semana([[X,50],[Y,50],[Z,50],['SD-4127',50]]);FC.setStock(S,stock([X,80],[Y,20],[Z,0]),'parcial');
  A.equal(it(S,X).pend,0);A.equal(it(S,X).state,'ok');A.equal(it(S,Y).pend,30);A.equal(it(S,Z).pend,50);A.equal(it(S,Z).stock,0);A.equal(it(S,Z).conf,true);
  const d=it(S,'SD-4127');A.equal(d.stock,null);A.equal(d.conf,false);A.equal(d.pend,50);const s=FC.compute(S,IX).sum;A.equal(s.okItems,1);A.equal(s.unkItems,1);A.equal(s.pendUnits,130)});
test('stock justo: no falta nada',()=>{const S=semana([[X,5]]);FC.setStock(S,stock([X,5]),'s');A.equal(it(S,X).pend,0)});
test('inventario completo: lo que no aparece es stock cero, y se puede cambiar',()=>{const S=semana([[X,5],[Y,5]]);FC.setStock(S,stock([X,2]),'inv',{full:true});A.equal(it(S,Y).stock,0);A.equal(it(S,Y).stockSrc,'full');A.equal(it(S,X).pend,3);
  FC.setFull(S,false);A.equal(it(S,Y).stock,null);FC.setFull(S,true);A.equal(it(S,Y).stock,0)});
test('inventario completo: lo ilegible o agrupado sigue siendo desconocido',()=>{const S=semana([[X,5],['CD-DQ541-1R',3]]);const g=IX.BY.get(1361);FC.setStock(S,[...stock([Y,1]),{key:FC.keyOf(1361,g.code),num:1361,code:g.code,q:9}],'inv',{full:true,unread:[linea(X,1).key]});
  A.equal(it(S,X).stock,null);A.equal(it(S,'CD-DQ541-1R').stock,null)});
test('mismo código en dos números de catálogo: el stock de uno no se da por bueno para el otro',()=>{const[a,b]=IX.BYCODE.get('CDDQ5411R');const k=x=>({key:FC.keyOf(x.p.num,x.code),num:x.p.num,code:x.code,q:3});const S=FC.newSession('x');FC.addOrder(S,{client:'A',no:'1',lines:[k(a),k(b)]});FC.setStock(S,[k(a)],'inv',{full:true});
  const I=FC.compute(S,IX).items;A.equal(I.length,2);A.equal(I.find(i=>i.num===a.p.num).pend,0);A.equal(I.find(i=>i.num===b.p.num).stock,null);A.equal(I.find(i=>i.num===b.p.num).pend,3)});
test('lista parcial: conserva el stock anterior; inventario completo: lo sustituye',()=>{const S=semana([[X,5],[Y,5]]);FC.setStock(S,stock([X,2]),'a');FC.setStock(S,stock([Y,1]),'b');A.equal(it(S,X).stock,2);A.equal(it(S,Y).stock,1);FC.setStock(S,stock([Y,4]),'c',{full:true});A.equal(it(S,X).stock,0)});
test('el mismo modelo en varios pedidos se suma una vez',()=>{const S=semana([[X,10]],[[X,15]]);FC.setStock(S,stock([X,5]),'s');const i=it(S,X);A.equal(i.dem,25);A.equal(i.pend,20);A.equal(i.cl.length,2)});
test('compra parcial: faltan 50, compro 30, quedan 20; deshacer',()=>{const S=semana([[X,50]]);FC.buy(S,it(S,X).key,30);let i=it(S,X);A.equal(i.pend,20);A.equal(i.bought,30);A.equal(i.state,'pend');
  FC.buy(S,i.key,20);A.equal(it(S,X).pend,0);A.equal(it(S,X).state,'comp');FC.undoLast(S,i.key);A.equal(it(S,X).pend,20);FC.undoLast(S,i.key);A.equal(it(S,X).pend,50);A.equal(FC.undoLast(S,i.key),0)});
test('pedido nuevo después de comprar: solo queda pendiente lo nuevo',()=>{const S=semana([[X,50]]);const k=it(S,X).key;FC.buy(S,k,50);FC.addOrder(S,{client:'OTRO',no:'N2',lines:[linea(X,8)]});A.equal(it(S,X).pend,8)});
test('marca entera comprada y deshecha sin perder compras parciales anteriores',()=>{const S=semana([[X,50],[Y,4],[Z,7]]);FC.buy(S,it(S,X).key,30);const C=FC.compute(S,IX).items.filter(i=>i.brand==='SANDA');const r=FC.buyAll(S,C);A.deepEqual([r.n,r.u],[2,24]);A.equal(it(S,X).pend+it(S,Y).pend,0);A.equal(it(S,Z).pend,7);
  FC.undoBatch(S,r.batch);A.equal(it(S,X).pend,20);A.equal(it(S,Y).pend,4);A.equal(FC.buyAll(S,[]),null)});
test('recibido: se marca, y lo ya contado en el stock nuevo no resta dos veces',()=>{const S=semana([[X,50]]);const k=it(S,X).key;FC.buy(S,k,30);FC.setRec(S,k,true);A.equal(it(S,X).rec,true);FC.absorbReceived(S);FC.setStock(S,stock([X,30]),'s');A.equal(it(S,X).pend,20)});
test('cantidad a mano: manda sobre el cálculo y avisa si el cálculo cambia',()=>{const S=semana([[X,10]]);const k=it(S,X).key;FC.setManual(S,k,12,10);A.equal(it(S,X).pend,12);FC.buy(S,k,5);A.equal(it(S,X).pend,7);A.equal(it(S,X).alerts.length,0);
  FC.addOrder(S,{client:'B',no:'2',lines:[linea(X,10)]});A.equal(it(S,X).alerts[0].t,'calc');A.equal(it(S,X).alerts[0].v,15);FC.setManual(S,k,null);A.equal(it(S,X).pend,15)});
test('faltas añadidas a mano: se suman sin descontar stock',()=>{const S=semana([[X,10]]);FC.setStock(S,stock([X,10]),'s');FC.addExtra(S,linea(X,6));A.equal(it(S,X).pend,6);FC.addExtra(S,linea(X,4));A.equal(it(S,X).pend,10);FC.dropExtra(S,it(S,X).key);A.equal(it(S,X).pend,0);
  const n=FC.parseNote('5 XL785 Alcatel',IX);FC.addExtra(S,n);A.equal(it(S,'XL785').brand,'ALCATEL');A.equal(it(S,'XL785').pend,5)});
test('proveedor habitual: agrupa varias marcas y se guarda una vez por marca',()=>{const S=semana([[X,5],[Z,7],['AL-XL685',2]]);const ST={sessions:{}};FC.setProv(ST,'SANDA','Mayorista Uno');FC.setProv(ST,'DVTECH','mayorista uno');
  const G=FC.groupItems(FC.compute(S,IX).items,'prov',ST.prov);A.deepEqual(G.map(g=>[g.name,g.models,g.units]),[['MAYORISTA UNO',2,12],[FC.NOPROV,1,2]]);A.equal(FC.provOf(ST.prov,'DV-TECH'),'MAYORISTA UNO')});
test('WhatsApp: solo modelo y cantidad pendiente',()=>{const S=semana([[X,50],[Y,4],[Z,7]]);FC.buy(S,it(S,X).key,30);FC.buy(S,it(S,Y).key,4);A.equal(FC.shareText(FC.compute(S,IX).items),'DV-DV307 x 7\nSD-4122 x 20')});

test('semana siguiente: pasa solo lo pendiente y no se duplica',()=>{const S=semana([[X,50],[Y,10],[Z,5]]);FC.setStock(S,stock([X,0],[Y,0],[Z,9]),'s');FC.buy(S,it(S,X).key,30);const ST={sessions:{[S.id]:S}};
  const t=FC.targetWeek(ST,S);A.equal(t.isNew,true);const B=t.S;ST.sessions[B.id]=B;A.deepEqual(FC.movePending(S,B,IX),{n:2,u:30});
  A.equal(it(B,X).pend,20);A.equal(it(B,Y).pend,10);A.equal(it(B,Z),undefined);A.equal(it(S,X).pend,0);A.equal(it(S,X).bought,30);
  A.equal(FC.targetWeek(ST,S).S,B);A.deepEqual(FC.movePending(S,B,IX),{n:0,u:0});A.equal(it(B,X).pend,20);
  FC.addOrder(S,{client:'TARDE',no:'T',lines:[linea(X,5)]});FC.movePending(S,B,IX);A.equal(it(B,X).pend,25);
  FC.unmove(ST,B.id);A.equal(it(S,X).pend,25);A.equal(it(B,X),undefined)});
test('semana siguiente: si no se sabía el stock, se compara con el inventario nuevo',()=>{const S=semana([[X,50]]),ST={sessions:{[S.id]:S}},B=FC.targetWeek(ST,S).S;ST.sessions[B.id]=B;FC.movePending(S,B,IX);A.equal(it(B,X).pend,50);FC.setStock(B,stock([X,100]),'inv',{full:true});A.equal(it(B,X).pend,0)});
test('la semana siguiente es el lunes posterior, también si se ha cambiado el nombre',()=>{const S=FC.newSession('x',FC.mondayOf(new Date(2026,11,30).getTime()));FC.rename(S,'Navidad');const ST={sessions:{[S.id]:S}};A.equal(FC.targetWeek(ST,S,new Date(2027,0,1).getTime()).S.name,'Semana del 04/01/2027');A.equal(FC.targetWeek(ST,S,new Date(2027,1,3).getTime()).S.name,'Semana del 01/02/2027')});

test('cambiar el nombre de la semana resiste la sincronización',()=>{const S=semana([[X,5]]);const ST={sessions:{[S.id]:S},at:1};const otro=clon(ST);
  // tras sincronizar, la pantalla sigue teniendo el mismo objeto
  FC.adoptStore(ST,FC.mergeStore(ST,clon(ST)));A.equal(ST.sessions[S.id],S);FC.rename(S,'Semana de Reyes');A.equal(ST.sessions[S.id].name,'Semana de Reyes');
  // otro dispositivo con el nombre antiguo hace un cambio posterior: el nombre nuevo se mantiene y su cambio también
  const O=otro.sessions[S.id];FC.buy(O,it(O,X).key,2);O.upd=S.upd+5000;const m=FC.mergeStore(ST,otro);A.equal(m.sessions[S.id].name,'Semana de Reyes');A.equal(it(m.sessions[S.id],X).pend,3);A.equal(FC.rename(S,'  '),false)});
test('compras a la vez en dos dispositivos: se conservan las dos, y lo deshecho no vuelve',()=>{const S=semana([[X,50]]);const k=it(S,X).key;FC.buy(S,k,1);const O=clon(S);FC.buy(S,k,10);FC.buy(O,k,5);const M=FC.mergeSession(S,O);A.equal(it(M,X).bought,16);
  const M2=clon(M);FC.undoLast(M,k);A.equal(it(FC.mergeSession(M2,M),X).bought,it(M,X).bought)});
test('sincronizar no altera una ficha de pedido abierta',()=>{const S=semana([[X,5]]),o=Object.values(S.orders)[0],ST={sessions:{[S.id]:S}},R=clon(ST);Object.values(R.sessions[S.id].orders)[0].client='NUEVO';Object.values(R.sessions[S.id].orders)[0].upd+=9999;FC.adoptStore(ST,FC.mergeStore(ST,R));A.equal(o.client,'NUEVO');A.equal(S.orders[o.id],o)});
test('datos guardados con la versión 1.0: mismas cantidades',()=>{const S=semana([[X,50],[Y,10],[Z,4]]);delete S.extra;delete S.carry;delete S.wk;const k=c=>linea(c,1).key;S.items[k(X)]={s:'pend',prev:30,at:1};S.items[k(Y)]={s:'comp',qb:10,at:1};S.items[k(Z)]={s:'rec',qb:4,at:1,note:'n'};
  A.equal(it(S,X).pend,20);A.equal(it(S,Y).state,'comp');A.equal(it(S,Z).state,'rec');FC.buy(S,k(X),5);A.equal(it(S,X).pend,15);FC.undoLast(S,k(Y));A.equal(it(S,Y).pend,10);A.equal(it(S,Z).note,'n');
  const T=semana([[X,50]]);T.items[k(X)]={prev:10,man:25,mb:40,at:1};A.equal(it(T,X).pend,25);A.equal(it(T,X).alerts.length,0);FC.buy(T,k(X),5);A.equal(it(T,X).pend,20)});
