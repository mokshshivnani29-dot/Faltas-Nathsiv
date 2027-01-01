/* Lectura de filas sueltas, notas, Excel y texto pegado */
const test=require('node:test'),A=require('node:assert/strict');
const{FC,IX}=require('./util.js');
const n=s=>{const r=FC.parseNote(s,IX);return r&&[r.q,r.code,r.num!=null]};
test('notas escritas de distintas formas',()=>{
  A.deepEqual(n('100—--321 mx'),[100,'321 SR-616SW',true]);A.deepEqual(n('50— pila 315mx'),[50,'315 SR-716SW',true]);A.deepEqual(n('50 pilas maxell 377'),[50,'377 SR-626SW',true]);A.deepEqual(n('CR2032 maxell x 20'),[20,'CR2032',true]);A.deepEqual(n('315mx - 50'),[50,'315 SR-716SW',true]);
  A.deepEqual(n('2—-Xl785 Alcatel'),[2,'XL785',false]);A.deepEqual(n('1— omron m3'),[1,'OMRON M3',false]);A.deepEqual(n('3 x SD-4122'),[3,'SD-4122',true]);A.deepEqual(n('DV-DV772: 4'),[4,'DV-DV772',true]);A.deepEqual(n('10 999mx'),[10,'999 MX',false])});
test('comentarios que no son artículos',()=>{for(const s of['Entregar el lunes','Llamar antes de las 12','15/12 por la mañana','3 días de plazo','10 % de descuento','Portes pagados'])A.equal(FC.parseNote(s,IX),null,s)});
const hoja=(...f)=>FC.parseSheet(f,IX,'order');const CAB=['Cantidad','Modelo','Descripción','Nº Cat.'];
test('Excel: modelo desconocido con número conocido conserva su modelo',()=>{const r=hoja(CAB,['2','DV-DV779','RADIO','934']);A.deepEqual([r.lines[0].code,r.lines[0].num,r.lines[0].q],['DV-DV779',934,2])});
test('Excel: un código dentro de la descripción no sustituye al modelo',()=>{const r=hoja(CAB,['2','ZZ-9988','CARGADOR PARA SD-4122','']);A.equal(r.lines[0].code,'ZZ-9988');A.equal(r.lines[0].num,null)});
test('la descripción puede llevar «base» o «total» sin perder la fila',()=>{const r=hoja(CAB,['3','SD-4122','TELEFONO CON BASE DE CARGA TOTAL','']);A.equal(r.lines.length,1);A.equal(r.lines[0].q,3)});
test('fila de totales y membrete no son artículos',()=>{const r=hoja(['REVISIÓN 2 sustituye a las anteriores'],['Calle Mayor 12 Madrid'],CAB,['3','SD-4122','X',''],['','','AUTONOMIA DE 29 HORAS',''],['55 artículos · 230 unidades'],['Total','','','55']);A.equal(r.lines.length,1);A.deepEqual(r.skip,[])});
test('una fila con cantidad y modelo ilegible se avisa',()=>{const r=hoja(CAB,['3','LAMPARA AZUL','LAMPARA','']);A.equal(r.lines.length,0);A.equal(r.skip.length,1)});
test('Excel con observaciones al final',()=>{const r=hoja(CAB,['3','SD-4122','X',''],['OBSERVACIONES'],['2 XL785 Alcatel'],['Entregar el lunes']);A.equal(r.lines.length,1);A.deepEqual(r.obs.map(o=>o.code),['XL785']);A.deepEqual(r.notes,['Entregar el lunes'])});
test('texto pegado: líneas normales, pilas y números',()=>{const r=FC.parseText('3617 2\nPH-HE3550WT x4\n50—317 mx\n2 DV-DV772\nhola',IX,'order');A.deepEqual(r.lines.map(l=>l.q),[2,4,50,2]);A.equal(r.lines[3].code,'DV-DV772');A.match(r.lines[2].code,/^317 /)});
test('marcas equivalentes: una sola forma',()=>{for(const b of['DV-TECH','DVTECH','dv tech','DVCTECH'])A.equal(IX.canon(b),'DVTECH',b);
  const v=new Map();IX.CAT.P.forEach(p=>{const b=IX.brandOf(p),k=FC.flat(b);if(!v.has(k))v.set(k,new Set());v.get(k).add(b)});for(const s of v.values())A.equal(s.size,1,[...s].join())});
test('todos los códigos del catálogo se reconocen como ellos mismos',()=>{const mal=[];IX.CAT.P.forEach(p=>IX.codesOf(p).forEach(c=>{const f=FC.flat(c);if(f.length<4||!/[A-Z]/.test(f)||!/\d/.test(f)&&f.length<6)return;const L=IX.BYCODE.get(f);if(!L.some(x=>FC.flat(x.code)===f))mal.push(c)}));A.deepEqual(mal,[])});
