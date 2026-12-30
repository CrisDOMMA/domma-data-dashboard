#!/usr/bin/env node
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../suscripciones/index.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const pure=script.slice(0,script.indexOf('function leer'));
const c=vm.createContext({Date,Number,URL,URLSearchParams});vm.runInContext(pure,c);
const run=s=>vm.runInContext(s,c);let ok=0;
function t(n,f){f();ok++;console.log('  ✅ '+n);}
t('corte en curso y meses cerrados',()=>{assert.equal(run("period('2026-12','2026-12-30')[0].end"),29);assert.equal(run("period('2026-11','2026-12-30')[0].end"),30);});
t('día 1 y cambio de año',()=>{assert.equal(run("defaultMonth('2027-01-01')"),'2026-12');assert.equal(run("shift('2027-01',-1)"),'2026-12');});
t('mes corto: 31 frente a 28 días',()=>{assert.equal(run("period('2027-03','2027-03-31')[1].end"),28);assert.equal(run("period('2027-03','2027-04-02')[0].end"),31);});
t('antes de agosto sin comparación',()=>assert.equal(run("total([],period('2026-08','2026-12-30')[1])"),null));
t('agregados, días ausentes y exclusión de todas las cifras',()=>{run("var rows=[{d:'2026-12-03',altas_clientas:4,reactiv_clientas:2,bajas_clientas:137,recuperadas:8,recuperadas_eur:4596,altas_mensual:3},{d:'2026-12-04',altas_clientas:10,bajas_clientas:1}];var p=period('2026-12','2026-12-30')[0]");assert.equal(run('total(rows,p).neto'),-122);assert.equal(run('total(rows,p,3).neto'),9);assert.equal(run('total(rows,p,3).recuperadas_eur'),0);assert.equal(run('total(null,p)'),null);assert.equal(run('total([],p).neto'),0);});
t('día atípico por mediana, mínimo y mayor día',()=>{assert.equal(run('atypical(rows,p).day'),3);assert.equal(run("atypical([{d:'2026-12-01',bajas_clientas:39}],p)"),null);assert.equal(run("atypical([{d:'2026-12-01',bajas_clientas:40},{d:'2026-12-02',bajas_clientas:40}],{ym:'2026-12',end:2})"),null);});
for(const [name,a,b,expected]of [['crecemos',{neto:2},null,'Crecemos: +2 clientas.'],['entran menos',{neto:-10,entran:80,bajas_clientas:90},{entran:100,bajas_clientas:100},'Perdemos 10 clientas. Entran menos.'],['se van más',{neto:-20,entran:100,bajas_clientas:120},{entran:100,bajas_clientas:100},'Perdemos 20 clientas. Se van más.'],['ambas',{neto:-40,entran:80,bajas_clientas:120},{entran:100,bajas_clientas:100},'Perdemos 40 clientas. Entran menos y se van más.'],['ninguna',{neto:-5,entran:95,bajas_clientas:100},{entran:100,bajas_clientas:100},'Perdemos 5 clientas.'],['sin comparación',{neto:-5},null,'Perdemos 5 clientas.']])t('veredicto '+name,()=>assert.equal(run(`verdict(${JSON.stringify(a)},${JSON.stringify(b)},null)`),expected));
t('aviso atípico y fallo sin cero falso',()=>{assert.match(run('verdict(total(rows,p),null,atypical(rows,p))'),/Ojo: el día 3 se fueron 137/);assert.equal(run('verdict(null,null,null)'),'No se ha podido cargar');});
t('guarda estricta de trimestrales nuevas',()=>{for(const flag of ['undefined','false','1',"'true'"])assert.equal(run(`planRows({rows:[],plan_12_semanas:${flag}},'2026-12')`),null);assert.equal(run("planRows({rows:[],plan_12_semanas:true},'2026-12').length"),0);assert.match(html,/Dato en corrección: faltan las trimestrales nuevas/);});
t('temprana en orden cronológico entre años',()=>assert.equal(run("cohorts({rows:['Nov 2026','Ene 2027','Sep 2026','Dic 2026','Oct 2026'].map(clave=>({clave,bloque:'temprana',mes:'todos'}))}).map(r=>r.clave).join(',')"),'Oct 2026,Nov 2026,Dic 2026,Ene 2027'));
t('motivos: top, resto, sin explicar y denominador completo',()=>{run("var b={rows:[['Otro motivo',40],['No dio motivo',10],['Precio',30],['Producto',20],['Entrega',8],['Frecuencia',2]].map(([clave,n])=>({clave,n,mes:'2026-12',bloque:'motivo'}))};var r=reasons(b,'2026-12')");assert.equal(run('r.total'),110);assert.equal(run('r.unknown'),50);assert.equal(run('r.top.map(r=>r.clave).join()'),'Precio,Producto,Entrega');assert.equal(run('r.rest[0].clave'),'Frecuencia');});
t('marketing sin fallos ni equipo; equipo solo admin',()=>{assert.equal(run("allowed('fallos','marketing')"),'resumen');assert.equal(run("allowed('equipo','marketing')"),'resumen');assert.equal(run("allowed('equipo','atc')"),'resumen');assert.equal(run("allowed('equipo','')"),'equipo');assert.match(script,/if\(adminRole\(role\)\)/);});
t('hash antiguos y hash inválido',()=>{for(const id of ['dia','porque','impacto','fallos','clientas','formulario','equipo'])assert.equal(run(`allowed('${id}','admin')`),id);assert.equal(run("allowed('bajas','admin')"),'porque');assert.equal(run("allowed('evil','admin')"),'resumen');assert.doesNotMatch(script,/domma_subs_tab/);assert.match(script,/open\(location.hash.slice\(1\)\)/);});
t('respuestas tardías quedan invalidadas',()=>{run('var g=latest();var first=g.next();var second=g.next()');assert.equal(run('g.is(first)'),false);assert.equal(run('g.is(second)'),true);assert((script.match(/if\(!gate.is\(v\)\)return/g)||[]).length>=4);});
t('fuentes independientes, errores de sesión y datos ausentes',()=>{assert.match(script,/previous\?\.dias\|\|data\?\.dias_prev/);assert.match(script,/r.status===401\|\|r.status===403/);assert.match(script,/request\('https:\/\/domma-analytics-api/);assert.match(script,/if\(!bajas\)line\(q2,falta\('bajas'\)\)/);assert.match(script,/if\(!bajas\)line\(outgoing,falta\('bajas'\)\)/);});
t('seguridad, formato y accesibilidad',()=>{assert.doesNotMatch(script,/innerHTML/);assert.equal(run('num(4596)'), '4.596');assert.equal(run('num(-4596)'), '−4.596');assert.match(html,/aria-live="polite"/);assert.match(html,/aria-pressed="false"/);assert.match(html,/overflow:auto/);assert.match(html,/repeat\(2,minmax\(0,1fr\)\)/);assert.match(html,/@media\(max-width:639px\)/);assert.match(script,/panels.get\(id\).focus/);});
t('iframes únicos, parámetros y vuelta',()=>{assert.match(script,/if\(!panels.has\(id\)\)/);for(const param of ['sub','_v','demo'])assert(script.includes(`searchParams.set('${param}'`));assert.match(script,/location.hostname==='localhost'/);assert.match(script,/← Volver al resumen/);assert.match(script,/\/marcador\?embed=1/);});
t('estilos compartidos y embed en marcador',()=>{assert.match(html,/href="\/hub.css"/);assert.match(html,/family=Instrument\+Sans:wght@400;500/);assert.match(fs.readFileSync(new URL('../marcador/index.html',import.meta.url),'utf8'),/if\(new URLSearchParams\(location.search\).get\('sub'\)==='1'\)document.documentElement.classList.add\('hub-embedded'\)/);});
console.log(`\n${ok} OK · 0 KO`);
// Integración DOM con API sintética y promesas controladas.
class El{constructor(){this.children=[];this.attrs={};this.events={};this.style={};this.hidden=false;this.textContent='';}append(...e){this.children.push(...e);}replaceChildren(...e){this.children=e;}setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,v){this.events[k]=v;}focus(){this.focused=true;}}
function fixture(role='admin',hash=''){
 const els=new Map(),get=id=>{if(!els.has(id))els.set(id,new El());return els.get(id);},pending=[],events={};
 const location={hash,search:'?_v=test&demo=1',hostname:'localhost',origin:'https://localhost',pathname:'/suscripciones'};
 const context=vm.createContext({Date,Number,URL,URLSearchParams,AbortSignal,location,document:{getElementById:get,querySelector:()=>get('subtitle'),createElement:()=>new El(),documentElement:{classList:{add(){}}}},localStorage:{getItem:k=>k==='domma_role'?role:k==='domma_analytics_token'?'synthetic-token':'',setItem(){throw Error('No debe guardar pestaña');}},history:{replaceState(a,b,url){location.hash=new URL(url,location.origin).hash;}},window:{addEventListener:(k,f)=>events[k]=f},fetch:(url,opts)=>new Promise(resolve=>pending.push({url,opts,reply:(data,status=200)=>resolve({ok:status===200,status,json:async()=>data})}))});
 vm.runInContext(script,context);return {context,get,pending,events,location,run:s=>vm.runInContext(s,context)};
}
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
const diary=ym=>({ym,hoy:'2026-12-30',dias:[{d:ym+'-02',altas_clientas:20,bajas_clientas:5,recuperadas:2,recuperadas_eur:120}],dias_prev:[],fallos:null});
const text=e=>e.textContent+' '+e.children.map(text).join(' ');
{
 const f=fixture();assert.equal(f.location.hash,'#resumen');assert.equal(JSON.stringify(JSON.parse(f.pending[0].opts.body)),'{}');f.pending[0].reply(diary('2026-12'));f.pending[1].reply({rows:[],meses:[]});await flush();assert.match(text(f.get('preguntas')),/\+15 clientas/);
 f.run("load('2026-11')");const old=f.pending.at(-1);f.run("load('2026-10')");const fresh=f.pending.at(-1);fresh.reply(diary('2026-10'));await flush();old.reply(diary('2026-11'));await flush();assert.equal(f.run('data.ym'),'2026-10');assert.equal(f.run('ym'),'2026-10');
 for(const id of ['dia','impacto']){f.run(`open('${id}',true)`);const p=f.run(`panels.get('${id}')`);const frame=p.children[1];assert.equal(new URL(frame.src,'https://localhost').searchParams.get('sub'),'1');assert.equal(new URL(frame.src,'https://localhost').searchParams.get('_v'),'test');assert.equal(new URL(frame.src,'https://localhost').searchParams.get('demo'),'1');f.run(`open('${id}')`);assert.equal(p.children[1],frame);p.children[0].events.click();assert.equal(f.location.hash,'#resumen');assert.equal(f.get('resumen').focused,true);}
 console.log('  ✅ integración: carga, cambios rápidos, iframes únicos, parámetros y foco');ok++;
}
{
 const f=fixture('marketing','#fallos');assert.equal(f.location.hash,'#resumen');assert.match(text(f.get('veredicto')),/^\s*$|Cargando/);f.pending[0].reply({},500);f.pending[1].reply({rows:[{bloque:'temprana',mes:'todos',clave:'Oct 2026',n:10,base:100,pct:10}],meses:[]});await flush();assert.match(text(f.get('preguntas')),/No se ha podido cargar/);assert.match(text(f.get('preguntas')),/10 %\s+se va antes/);assert.doesNotMatch(text(f.get('preguntas')),/Recuperamos|Ver fallos/);assert.equal(f.get('pestanas').children.length,2);console.log('  ✅ integración: fuente caída, temprana independiente y marketing');ok++;
}
{
 // Mientras carga dice «Cargando…»; solo dice que falló cuando ha fallado.
 const f=fixture();f.pending[0].reply(diary('2026-12'));await flush();const antes=text(f.get('preguntas'));assert.match(antes,/Cargando…/);assert.doesNotMatch(antes,/No se ha podido cargar/);
 f.pending[1].reply({},500);await flush();assert.match(text(f.get('preguntas')),/No se ha podido cargar/);
 console.log('  ✅ integración: cargando no es un error');ok++;
}
{
 // Mensual y trimestral por separado, y sin tasa por plan si el dato no incluye el trimestral nuevo.
 const plan=[['Cada 4 semanas',427,1918,22.3],['Cada 3 meses',48,302,15.9]].map(([clave,n,base,pct])=>({mes:'2026-12',bloque:'plan',clave,n,base,pct}));
 for(const ok12 of [true,undefined]){const f=fixture();f.pending[0].reply(diary('2026-12'));f.pending[1].reply({rows:plan,meses:[],plan_12_semanas:ok12});await flush();const v=text(f.get('preguntas'));if(ok12){assert.match(v,/Trimestral[\s\S]*48[\s\S]*15,9 %/);assert.match(v,/Mensual[\s\S]*427[\s\S]*22,3 %/);}else{assert.match(v,/Dato en corrección/);assert.doesNotMatch(v,/15,9 %/);}}
 console.log('  ✅ integración: mensual y trimestral separados');ok++;
}
{
 // El panel de Bajas responde 403 a retención: no es una sesión caducada. Un 401 sí lo es.
 for(const [status,aviso]of [[403,false],[401,true]]){const f=fixture('admin');f.get('sesion').hidden=true;f.pending[0].reply(diary('2026-12'));f.pending[1].reply({},status);await flush();assert.equal(!f.get('sesion').hidden,aviso);if(!aviso)assert.match(text(f.get('preguntas')),/Tu usuario no ve este dato/);}
 console.log('  ✅ integración: sin permiso no es sesión caducada');ok++;
}


for(const [role,ids,first] of [['admin',['resumen','porque','fallos','clientas','equipo'],'resumen'],['',['resumen','porque','fallos','clientas','equipo'],'resumen'],['marketing',['resumen','porque'],'resumen'],['retencion',['fallos','clientas','porque'],'fallos'],['operaciones',['resumen','porque'],'resumen']]){
 const f=fixture(role,'#prohibido');assert.equal(f.location.hash,'#'+first);assert.deepEqual(Array.from(f.run('[...tabs.keys()]')),ids);
 if(role==='retencion'){assert.equal(f.pending.length,0);f.run("open('porque')");assert.match(f.run("panels.get('porque').children.at(-1).src"),/vista=formulario/);assert.equal(f.run("panels.get('porque').children.length"),1);}
 ok++;console.log('  ✅ pestañas y vista por defecto de '+(role||'admin vacío'));
 for(const id of ['resumen','porque','fallos','clientas','equipo','dia','impacto','formulario']){f.run(`open('${id}')`);assert.equal(f.location.hash,'#'+run(`allowed('${id}','${role}')`));}
}
{
 const f=fixture();f.run("open('bajas')");assert.equal(f.location.hash,'#porque');
 const paths={porque:'/bajas-panel',fallos:'/retencion',clientas:'/bajas',formulario:'/bajas',equipo:'/marcador',dia:'/diario',impacto:'/impacto'};
 for(const [id,path]of Object.entries(paths)){f.run(`open('${id}',true)`);const p=f.run(`panels.get('${id}')`),frame=p.children.at(-1),url=new URL(frame.src,'https://localhost');assert.equal(url.pathname,path);if(['clientas','formulario'].includes(id))assert.equal(url.searchParams.get('vista'),id);f.run(`open('${id}')`);assert.equal(p.children.at(-1),frame);assert.equal(f.run(`tabs.get('${['dia','impacto'].includes(id)?'resumen':id==='formulario'?'porque':id}').attrs['aria-selected']`),'true');}
 f.location.hash='#equipo';f.events.hashchange();assert.equal(f.location.hash,'#equipo');
 f.run("tabs.get('equipo').events.keydown({key:'Home',preventDefault(){}})");assert.equal(f.location.hash,'#resumen');
 ok++;console.log('  ✅ roles, valores por defecto, alias, rutas completas y teclado');
}
// Ejecuta exclusivamente la organización por vista; no modifica ni simula las consultas de Fichas.
{
 const source=fs.readFileSync(new URL('../bajas/index.html',import.meta.url),'utf8');
 const code=source.slice(source.indexOf('const vistaParam='),source.indexOf('// Embebido dentro'));
 for(const vista of ['clientas','formulario','desconocida',''])for(const role of ['admin','retencion']){
  const tabs=['resumen','porque','movimientos','duplicados','clientas'].map(t=>({dataset:{t},hidden:false,classList:{toggle(){}}}));let order=[],note='';
  const bar={append:b=>order.push(b.dataset.t),before:n=>note=n.textContent};
  const c=vm.createContext({URLSearchParams,location:{search:vista?'?vista='+vista:''},localStorage:{getItem:()=>role},document:{querySelector:s=>s==='.tabs'?bar:tabs.find(b=>s.includes('"'+b.dataset.t+'"')),querySelectorAll:()=>tabs,createElement:()=>({})}});
  vm.runInContext("let TAB='resumen';"+code,c);
  assert.deepEqual(order,vista==='clientas'?['clientas','movimientos','duplicados']:vista==='formulario'?['resumen','porque']:[]);
  assert.equal(vm.runInContext('TAB',c),vista==='clientas'?'clientas':'resumen');
  assert.deepEqual(tabs.filter(b=>!b.hidden).map(b=>b.dataset.t),vista==='clientas'?['movimientos','duplicados','clientas']:vista==='formulario'?['resumen','porque']:['resumen','porque','movimientos','duplicados','clientas']);
  if(vista==='formulario'){assert.match(note,/Aquí se cuentan pasos/);assert.equal(note.includes('El total'),role==='admin');}else assert.equal(note,'');
 }
 ok++;console.log('  ✅ bajas: vista clientas, formulario, desconocida y ausente, por rol');
}

{
 for(const role of ['admin','marketing','operaciones']){
  const f=fixture(role);const d=diary('2026-12');d.fallos={abiertos:17};f.pending[0].reply(d);f.pending[1].reply({rows:[],meses:[]});await flush();
  const rendered=text(f.get('preguntas'));assert.equal(rendered.includes('Cobros recuperados'),role==='admin');assert.equal(rendered.includes('Fallos de pago esta mañana'),role==='admin');
  if(role==='admin'){const kpis=f.get('preguntas').children[0];assert.equal(kpis.children.length,4);kpis.children[3].events.click();assert.equal(f.location.hash,'#fallos');f.run("ym='2026-11';render()");assert.doesNotMatch(text(f.get('preguntas')),/Fallos de pago esta mañana/);f.run("ym='2026-12';data.fallos=null;render()");assert.doesNotMatch(text(f.get('preguntas')),/Fallos abiertos ahora/);}
 }
 ok++;console.log('  ✅ KPIs por rol, fallos solo actuales y botón completo');
}
{
 // El atributo hidden no basta: .tab lleva display:flex y lo pisaba (visto en la web el 30-dic).
 assert.match(fs.readFileSync(new URL('../bajas/index.html',import.meta.url),'utf8'),/\.tab\[hidden\]\{display:none\}/);
 console.log('  ✅ las pestañas ocultas de Fichas no se ven');ok++;
}
console.log(`\n${ok} OK · 0 KO (incluye integración y vistas de bajas)`);
