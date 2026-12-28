import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const html=await readFile(new URL('../incidencias/index.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function setup(){
 const elements=new Map();
 const get=id=>{if(!elements.has(id))elements.set(id,{value:'',innerHTML:'',textContent:'',style:{},insertAdjacentHTML(position,text){this.innerHTML+=text;},classList:{toggle(){},contains(){return false;}},addEventListener(type,fn){this[type]=fn;}});return elements.get(id);};
 get('rango').value='todo';get('fEstado').value='vivas';
 const calls=[];
 const context={document:{getElementById:get},location:{hostname:'localhost',hash:'',search:'',pathname:'/incidencias/'},window:{},localStorage:{getItem(){return '';}},URLSearchParams,fetch:async(url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return {status:200,json:async()=>({ok:true,incidencias:context.fixture||[],envios:{},n:10})};}};
 runInNewContext(script,context);
 return {get,context,calls,run:code=>runInNewContext(code,context)};
}
const row=(id,estado,dias,gestionado_por='',extra={})=>({id,estado,dias,gestionado_por,ambito:'transporte',cliente_nombre:'Persona ficticia '+id,...extra});
const data=[row(1,'abierta',27,'Alba'),row(2,'en_gestion',7,'Alba'),row(3,'a_la_espera',6,'Bruna'),row(4,'abierta',0),row(5,'revision_facturacion',90,'Alba'),row(6,'abierta',100,'Alba',{es_test:1}),row(7,'resuelta',80,'Bruna')];
function populate(s,rows=data){s.context.fixture=rows;s.run('COMPLETO=fixture;repartir(fixture);pintarContador();actualizarGestiona()');}
const tick=()=>new Promise(r=>setImmediate(r));
test('excluye facturación y pruebas, agrupa, umbral 7 y antigüedad natural',()=>{
 const s=setup();populate(s);const h=s.get('contadorContenido').innerHTML;
 assert.match(h,/Todas<\/span><span>4/);assert.match(h,/Alba<\/span><span>2/);assert.match(h,/Bruna<\/span><span>1/);
 assert.match(h,/2<small class="atrasadas">7 días o más/);assert.match(h,/27 días/);assert.match(h,/Sin asignar/);assert.match(h,/hoy/);assert.match(h,/Aparte: 1 en revisión de facturación/);
 assert.ok(h.indexOf('Alba')<h.indexOf('Bruna'));
 populate(s,[row(8,'abierta',1)]);assert.match(s.get('contadorContenido').innerHTML,/1 día</);
 populate(s,[row(8,'abierta',6)]);assert.doesNotMatch(s.get('contadorContenido').innerHTML,/class="atrasadas"/);
 populate(s,[row(8,'abierta',7)]);assert.match(s.get('contadorContenido').innerHTML,/1<small class="atrasadas">7 días o más/);
});
test('cero real y revisión aparte',()=>{const s=setup();populate(s,[data[4],data[5]]);assert.match(s.get('contadorContenido').innerHTML,/No hay incidencias abiertas/);assert.match(s.get('contadorContenido').innerHTML,/Aparte: 1/);});
test('nombre malicioso escapado en contador, select y lista',()=>{
 const s=setup();const name='\"><img src=x onerror=alert(1)>';populate(s,[row(1,'abierta',7,name)]);s.run('pintarLista()');
 for(const id of ['contadorContenido','fGestiona','tbody']){assert.doesNotMatch(s.get(id).innerHTML,/<img/);assert.match(s.get(id).innerHTML,/&lt;img/);}
});
test('clic accesible filtra persona y ordena por días sin priorizar reloj',()=>{
 const s=setup();populate(s,[...data,row(8,'abierta',1,'Alba',{limite_respuesta_at:'2020-01-01'})]);
 s.get('contadorContenido').click({target:{closest(){return {dataset:{persona:'1'}};}}});
 assert.equal(s.get('fGestiona').value,'persona:Alba');assert.equal(s.get('fEstado').value,'vivas');assert.equal(s.run('TAB'),'listado');
 assert.deepEqual(Array.from(s.run('LISTA_VISTA.map(r=>r.id)')),[1,2,8]);
 s.run('ORDEN_CONTADOR=false;pintarLista()');assert.equal(s.run('LISTA_VISTA[0].id'),8);
 s.run("abrirContador('')");assert.deepEqual(Array.from(s.run('LISTA_VISTA.map(r=>r.id)')),[4]);
 s.run('abrirContador(null)');assert.equal(s.run('LISTA_VISTA.length'),5);
});
test('load reutiliza listado completo: cuatro llamadas existentes y contador independiente del periodo',async()=>{
 const s=setup();s.context.fixture=data;s.get('desde').value='2026-12-01';s.get('fAmbito').value='almacen';s.run('load()');assert.equal(s.get('contadorContenido').textContent,'Cargando…');await tick();
 assert.equal(s.calls.length,4);assert.equal(s.calls.filter(([url,b])=>url.endsWith('/list')&&Object.keys(b).length===0).length,1);assert.match(s.get('contadorContenido').innerHTML,/Todas<\/span><span>4/);
 s.run("abrirContador('Alba')");await tick();assert.equal(s.calls.length,8);for(const id of ['desde','hasta','fAmbito'])assert.equal(s.get(id).value,'');assert.equal(s.get('rango').value,'todo');assert.equal(s.run('LISTA_VISTA.length'),2);
});
test('error de carga nunca muestra cero y respeta guardia de cargas antiguas',async()=>{
 const s=setup();s.run("api=()=>Promise.resolve({ok:false});load()");await tick();assert.equal(s.get('contadorContenido').textContent,'No se ha podido cargar');
 const t=setup();t.run('pendientes=[];api=(path,body)=>path.endsWith("/list")&&Object.keys(body).length===0?new Promise(resolve=>pendientes.push(resolve)):Promise.resolve({ok:true,incidencias:[],envios:{}});load();load()');
 t.context.fixture=data;t.run('pendientes[1]({ok:true,incidencias:fixture})');await tick();t.run('pendientes[0]({ok:false})');await tick();assert.match(t.get('contadorContenido').innerHTML,/Todas<\/span><span>4/);
});
test('KPI excluye facturación y el badge cuadra con el contador',()=>{const s=setup();populate(s);s.run('pintarKpis()');assert.match(s.get('kpis').innerHTML,/Abiertas del periodo<\/div><div class="n amber">4/);assert.equal(s.get('badgeAbiertas').textContent,4);});
test('sección compartida y filtro en listado',()=>{assert.ok(html.indexOf('<section id="contador"')<html.indexOf('<div class="tabs">'));assert.ok(html.indexOf('id="fGestiona"')>html.indexOf('id="vListado"'));assert.ok(html.indexOf('id="fGestiona"')<html.indexOf('id="tbody"'));});

test('fallo de red y respuesta incompleta del listado completo muestran error',async()=>{
 for(const respuesta of ["Promise.reject(Error('offline'))",'Promise.resolve({ok:true})']){
  const s=setup();s.run(`api=(path,body)=>path.endsWith('/list')&&Object.keys(body).length===0?${respuesta}:Promise.resolve({ok:true,incidencias:[],envios:{}});load()`);await tick();assert.equal(s.get('contadorContenido').textContent,'No se ha podido cargar');
 }
});
test('refresco de 2 minutos: el contador se actualiza con y sin filtros',async()=>{
 for(const [desde,llamadas] of [['',1],['2026-12-20',2]]){
  const s=setup();s.context.fixture=data;let tic;s.context.setInterval=fn=>{tic=fn;};s.context.document.hidden=false;
  s.run("usarPreset=()=>{};arrancar()");s.get('desde').value=desde;s.context.fixture=[row(1,'abierta',30,'Alba')];
  tic();await tick();assert.equal(s.calls.length,llamadas);assert.match(s.get('contadorContenido').innerHTML,/Todas<\/span><span>1<small>abiertas.*30 días/);
 }
});
