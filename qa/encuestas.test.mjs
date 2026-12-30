import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../encuestas/index.html',import.meta.url),'utf8');
const fixture=JSON.parse(readFileSync(new URL('../../domma-atc/qa/encuestas-demo.json',import.meta.url),'utf8'));
async function panel({sinSesion=false,status=200,fallo=false,pendiente=false}={}){
 const elementos=new Map(),get=id=>{if(!elementos.has(id))elementos.set(id,{innerHTML:'',textContent:id==='estado'?'Cargando encuestas…':'',setAttribute(){}});return elementos.get(id);};
 let descargas=0;const c=vm.createContext({document:{getElementById:get,createElement:()=>({click(){descargas++;},remove(){}}),body:{appendChild(){}}},location:{hostname:'localhost',search:sinSesion?'':'?demo=1'},URLSearchParams,URL:{createObjectURL:()=>'',revokeObjectURL(){}},Blob,setTimeout,localStorage:{getItem:()=>''},fetch:async()=>{if(fallo)throw Error();if(pendiente)return new Promise(()=>{});return {ok:status===200,status,json:async()=>structuredClone(fixture)};}});
 vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],c);await new Promise(r=>setImmediate(r));return {c,get,run:s=>vm.runInContext(s,c),descargas:()=>descargas};
}
const plain=v=>JSON.parse(JSON.stringify(v));
test('Todas las combinaciones usan la misma población para cifras, barras, lista y CSV',async()=>{
 const {c,run}=await panel();c.filas=fixture.encuestas;
 for(const tipo of ['todas','nueva','experiencia','anterior'])for(const persona of ['todas','carme','martina','valentina'])for(const periodo of ['todo','mes','tres']){
  const inicio={mes:'2026-12-01',tres:'2026-10-01',todo:''}[periodo];
  const esperado=fixture.encuestas.filter(r=>(tipo==='todas'||r.tipo===tipo)&&(persona==='todas'||r.persona===persona)&&(!inicio||(new Date(r.creada_en).toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'})>=inicio)));
  c.f={tipo,persona,periodo};const v=plain(run("calcular(poblacion(filas,f,new Date('2026-12-30T15:00:00Z')))"));
  const rs=esperado.filter(r=>r.respondida_en);assert.equal(v.creadas,esperado.length);assert.equal(v.respuestas.length,rs.length);assert.equal(v.barras.reduce((s,b)=>s+b.total,0),rs.length);assert.equal(v.bajas,rs.filter(r=>r.nota<=2).length);assert.equal(v.media,rs.length?rs.reduce((s,r)=>s+r.nota,0)/rs.length:null);
  c.esperado=esperado;const csv=run('generarCSV(poblacion(filas,f,new Date("2026-12-30T15:00:00Z")))');assert.equal(csv,run('generarCSV(esperado)'));
 }
});
test('Bordes de mes en Madrid, cambio de año y horario de verano; creación, no respuesta',async()=>{
 const {c,run}=await panel();
 for(const [ahora,periodo,dentro,fuera] of [['2026-12-15','mes','2026-11-30T23:00:00Z','2026-11-30T22:59:59Z'],['2026-04-15','mes','2026-03-31T22:00:00Z','2026-03-31T21:59:59Z'],['2027-01-15','tres','2026-10-31T23:00:00Z','2026-10-31T22:59:59Z']]){
  c.filas=[dentro,fuera].map(creada_en=>({creada_en,respondida_en:'2027-03-01',nota:5}));c.f={tipo:'todas',persona:'todas',periodo};c.ahora=ahora;assert.equal(run('poblacion(filas,f,new Date(ahora)).length'),1);
 }
});
test('Notas bajas primero y luego fecha; todas las respuestas, 20 y Ver más; HTML escapado',async()=>{
 const {c,run,get}=await panel();c.filas=fixture.encuestas;const rs=plain(run('calcular(filas).respuestas'));let altas=false;
 for(let i=0;i<rs.length;i++){if(rs[i].nota>2)altas=true;else assert.equal(altas,false);if(i&&((rs[i].nota<=2)===(rs[i-1].nota<=2)))assert.ok(rs[i-1].respondida_en>=rs[i].respondida_en);}
 assert.equal((get('app').innerHTML.match(/<li>/g)||[]).length,20);assert.match(get('app').innerHTML,/Ver más/);
 run("datos.encuestas[1].comentario='<img onerror=alert(1)> & fin';visibles=100;pintar()");const h=get('app').innerHTML;assert.match(h,/&lt;img onerror=alert\(1\)&gt; &amp; fin/);assert.doesNotMatch(h,/<img/);assert.match(h,/Sin comentario/);assert.equal((h.match(/<li>/g)||[]).length,54);assert.doesNotMatch(h,/id="mas"/);
 assert.equal(run("ficha('clienta:123')"),'https://admin.shopify.com/store/wearedomma/customers/123');for(const ref of ['clienta:123x','clienta:<img>','javascript:alert(1)']){c.ref=ref;assert.equal(run('ficha(ref)'),'');}
});
test('CSV BOM, acentos, punto y coma, comillas, CRLF y saltos conservados; fórmulas neutralizadas',async()=>{
 const {c,run}=await panel();c.filas=[{creada_en:'2026-12-01',respondida_en:'2026-12-02',nota:5,tipo:'experiencia',persona:'carme',canal:'email',comentario:'Atención; "sí"\nSegunda línea'}];
 const csv=run('generarCSV(filas)');assert.ok(csv.startsWith('\uFEFF'));assert.match(csv,/"Quién atendió"/);assert.match(csv,/"Atención; ""sí""\nSegunda línea"/);assert.ok(csv.endsWith('\r\n'));
 for(const texto of ['=1','+1','-1','@a','\ttexto','\rtexto','  =1','  +1','  -1','  @a','  \ttexto','  \rtexto']){c.texto=texto;assert.ok(run('celdaCSV(texto)').startsWith('"\''));}
 assert.equal(run("celdaCSV('  normal')"),'"  normal"');assert.equal(run('generarCSV([])'),null);
});
test('Sin respuestas no descarga; filtros reinician paginación y aplican al CSV',async()=>{
 const {c,run,get,descargas}=await panel();run("tipo='nueva';persona='carme';periodo='todo';visibles=60;cambiar()");assert.equal(run('visibles'),20);const csv=run('generarCSV(filtradas())');assert.doesNotMatch(csv,/Martina|Valentina|Con experiencia|Anteriores/);
 run('datos.encuestas=[];pintar();descargar()');assert.equal(descargas(),0);assert.match(get('estado').textContent,/Sin respuestas para descargar/);assert.match(get('app').innerHTML,/Sin respuestas/);assert.doesNotMatch(get('app').innerHTML,/0 de 5/);
});
test('Estados de carga, sesión, error y límite visibles; ATC sin restos del bloque',async()=>{
 for(const [opciones,texto] of [[{sinSesion:true},/Sin sesión/],[{status:401},/Sin sesión o sin permiso/],[{fallo:true},/No se han podido/],[{pendiente:true},/Cargando encuestas/]]){const {get}=await panel(opciones);assert.match(get('estado').textContent+get('estado').innerHTML,texto);}
 const {run,get}=await panel();run('datos.limite_alcanzado=true;pintar()');assert.match(get('app').innerHTML,/Cifras, respuestas y CSV parciales/);
 const atc=readFileSync(new URL('../atc/index.html',import.meta.url),'utf8');assert.doesNotMatch(atc,/encuesta/i);new vm.Script(atc.match(/<script>([\s\S]*?)<\/script>/)[1]);
});
test('CUPIDO conserva prioridad de ficha al crear encuesta',()=>{
 const llamadas=readFileSync(new URL('../llamadas/index.html',import.meta.url),'utf8');
 const linea=llamadas.match(/const ref=c\?.*;/)[0];
 const referencia=new Function('c','nid',linea+'return ref;');const nid=v=>String(v??'').split('.')[0].trim();
 assert.equal(referencia({customer_id:123,asesoria_id:7,coach_uid:'a',contract_id:8},nid),'clienta:123');
 assert.equal(referencia({asesoria_id:7,coach_uid:'a',contract_id:8},nid),'ases:7');
 assert.equal(referencia({coach_uid:'a',contract_id:8},nid),'coach:a');
 assert.equal(referencia({contract_id:8},nid),'contrato:8');assert.equal(referencia({},nid),null);assert.equal(referencia(null,nid),null);
 assert.match(llamadas,/JSON.stringify\(\{persona,canal,tipo,caso_ref:ref\}\)/);
});
