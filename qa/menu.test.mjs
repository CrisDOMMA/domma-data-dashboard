#!/usr/bin/env node
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
let ok=0;
function t(n,f){f();ok++;console.log('  ✅ '+n);}
const plain=v=>JSON.parse(JSON.stringify(v));
const views=vm.runInNewContext('('+script.match(/const VIEWS=(.*);/)[1]+')');
const roles=vm.runInNewContext('('+script.match(/const ROLE_VIEWS = (.*);/)[1]+')');
const nav=html.match(/<nav class="sb-nav">([\s\S]*?)<\/nav>/)[1];
const buttons=[...nav.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(m=>({view:m[1].match(/data-view="([^"]+)"/)[1],attrs:m[1],text:m[2].replace(/<span\b[^>]*>[\s\S]*?<\/span>/,'').replace(/<[^>]+>/g,'').trim(),icon:m[2].match(/<span class="ic">([^<]+)<\/span>/)[1]}));
const groups=[...nav.matchAll(/<div role="group" aria-label="([^"]+)">\s*<div class="sb-group">([^<]+)<\/div>([\s\S]*?)\n      <\/div>/g)].map(m=>({label:m[1],heading:m[2],views:[...m[3].matchAll(/data-view="([^"]+)"/g)].map(b=>b[1])}));
const expected=[["Negocio", [["metrics", "Métricas de negocio"], ["objetivos", "Objetivos"]]], ["Marketing y captación", [["quiz", "Quiz"]]], ["Atención al cliente y retención", [["llamadas", "A quién llamo (CUPIDO)"]]], ["Operaciones y logística", [["incidencias", "Incidencias"]]], ["Analítica", [["suscripciones", "Suscripciones y fallos de pago"], ["luna", "LUNA"], ["encuestas", "Encuestas ATC"]]]];
t('cada botón existe en VIEWS y cada vista tiene un único botón',()=>{assert.equal(new Set(buttons.map(b=>b.view)).size,buttons.length);assert.deepEqual(buttons.map(b=>b.view).sort(),Object.keys(views).filter(v=>!['diario','bajaspanel','impacto','okrs','atc','retencion','bajas','marcador'].includes(v)).sort());assert.equal(views.atc,'/atc?embed=1');assert.equal(views.okrs,'/okrs?embed=1');assert.equal(views.impacto,'/impacto?embed=1');});
t('ROLE_VIEWS conserva exactamente los accesos',()=>assert.deepEqual(plain(roles),{marketing:['objetivos','metrics','quiz','luna','suscripciones'],equipo:['objetivos'],retencion:['llamadas','suscripciones','incidencias','objetivos'],operaciones:['incidencias','objetivos']}));
t('todos los botones pertenecen a un bloque accesible con cabecera',()=>{assert.deepEqual(groups.flatMap(g=>g.views),buttons.map(b=>b.view));for(const g of groups)assert.equal(g.label,g.heading);});
t('orden y textos exactos de los cinco bloques',()=>assert.deepEqual(groups.map(g=>[g.heading,g.views.map(v=>[v,buttons.find(b=>b.view===v).text])]),expected));
t('iconos, onclick y objetivos ocultos por defecto',()=>{assert.deepEqual(buttons.map(b=>b.icon),['📊','🎯','🧬','📞','📦','📅','🌙','📝']);for(const b of buttons)assert(b.attrs.includes(`onclick="nav('${b.view}',this)"`));assert(buttons.find(b=>b.view==='objetivos').attrs.includes('style="display:none"'));});
// Ejecuta las funciones reales con un DOM mínimo: detecta también si se omite
// actualizarGrupos() después de aplicar permisos o de resolver el acceso.
function fixture(role,abiertos=false,search='',hash=''){
 const items=buttons.map(b=>({style:{display:b.view==='objetivos'?'none':''},getAttribute:()=>b.view,view:b.view,scrolls:[],scrollIntoView(options){assert.equal(this.classList.active,true);this.scrolls.push(plain(options));},classList:{add(){this.active=true;},remove(){this.active=false;}}}));
 const blocks=groups.map(g=>({style:{},members:new Set(items.filter(b=>g.views.includes(b.view))),querySelectorAll(){return [...this.members];},heading:g.heading,append(item){for(const other of blocks){other.members?.delete(item);}this.members.add(item);},primero(item){for(const other of blocks)other.members.delete(item);this.members=new Set([item,...this.members]);}}));
 const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{style:{},classList:{add(){},toggle(){return true;}},addEventListener(){}});return elements.get(id);};
 const context={console,URL,URLSearchParams,Date,AbortSignal,location:{search,hash,origin:'https://hub.example',hostname:'hub.example'},localStorage:{getItem:k=>k==='domma_role'?role:null,setItem(){}},document:{getElementById:get,querySelectorAll:s=>s==='.sb-item'?items:blocks,querySelector:s=>s==='.subscription-label'?get('subscription-label'):s.endsWith('.sb-group')?{after:item=>blocks.find(b=>s.includes(b.heading)).primero(item)}:s.includes('[role=')?blocks.find(b=>s.includes(b.heading)):items.find(b=>s.includes('"'+b.view+'"')||s==='[data-view='+b.view+']')},fetch:async()=>({ok:true,json:async()=>({ok:abiertos})})};
 vm.createContext(context);vm.runInContext(script,context);
 return {items,blocks,get,run:s=>vm.runInContext(s,context)};
}
t('Suscripciones es la primera de Analítica para administración y marketing',()=>{for(const role of ['admin','marketing']){const f=fixture(role);f.run('aplicarPermisos()');assert.equal([...f.blocks.find(b=>b.heading==='Analítica').members][0].view,'suscripciones');}});
const headings={"admin": [["Negocio", "Marketing y captación", "Atención al cliente y retención", "Operaciones y logística", "Analítica"], ["Negocio", "Marketing y captación", "Atención al cliente y retención", "Operaciones y logística", "Analítica"]], "marketing": [["Negocio", "Marketing y captación", "Analítica"], ["Negocio", "Marketing y captación", "Analítica"]], "retencion": [["Atención al cliente y retención", "Operaciones y logística"], ["Negocio", "Atención al cliente y retención", "Operaciones y logística"]], "operaciones": [["Operaciones y logística"], ["Negocio", "Operaciones y logística"]], "equipo": [[], ["Negocio"]]};
for(const role of Object.keys(headings))for(const abiertos of [false,true]){
 const f=fixture(role,abiertos);f.run('aplicarPermisos()');await f.run('comprobarObjetivos()');
 t(`cabeceras y botones de ${role}, objetivos ${abiertos?'abiertos':'cerrados'}`,()=>{assert.deepEqual(f.blocks.filter(g=>g.style.display!=='none').map(g=>g.heading),headings[role][Number(abiertos)]);assert.deepEqual(f.items.filter(b=>b.style.display!=='none').map(b=>b.view),buttons.filter(b=>b.view==='objetivos'?abiertos:(!roles[role]?b.view!=='retencion':roles[role].includes(b.view))).map(b=>b.view));});
 // Reaplicar permisos debe volver a ocultar objetivos y sus bloques vacíos.
 f.run('aplicarPermisos()');assert.deepEqual(f.blocks.filter(g=>g.style.display!=='none').map(g=>g.heading),headings[role][0]);
}
for(const [search,hash,view,active] of [['?view=encuestas','','encuestas','encuestas'],['?view=suscripciones','','suscripciones','suscripciones'],['?view=quizpubli','','quizpubli','quiz'],['?view=quiz','#suscripciones','quiz','quiz']]){
 const f=fixture('admin',false,search,hash);await f.run('showApp()');
 t(`arranque admin ${search||hash}`,()=>{assert.equal(f.items.find(b=>b.classList.active)?.view,active);assert.deepEqual(f.items.find(b=>b.view===active).scrolls,[{block:'nearest'}]);assert.equal(f.items.reduce((n,b)=>n+b.scrolls.length,0),1);const src=f.get('content').src;assert(src.startsWith(view==='quizpubli'?'/quiz?quiz=publi':views[view]));});
}
for(const role of Object.keys(headings))for(const abiertos of [false,true]){
 const f=fixture(role,abiertos,'?view=okrs');await f.run('showApp()');
 const initial=abiertos&&['retencion','operaciones','equipo'].includes(role)?'objetivos':role==='marketing'||role==='admin'?(role==='admin'?undefined:'metrics'):roles[role][0];
 assert.equal(f.items.find(b=>b.classList.active)?.view,initial);
}
for(const [view,tab] of Object.entries({diario:'dia',bajaspanel:'porque',impacto:'impacto',retencion:'fallos',bajas:'clientas',marcador:'equipo'}))for(const hash of [false,true]){
 const f=fixture('admin',false,hash?'':'?view='+view,hash?'#'+view:'');await f.run('showApp()');
 t(`enlace antiguo admin ${hash?'#':'?view='}${view}`,()=>{assert.equal(f.items.find(b=>b.classList.active)?.view,'suscripciones');const url=new URL(f.get('content').src,'https://hub.example');assert.equal(url.pathname,'/suscripciones');assert.equal(url.searchParams.get('embed'),'1');assert(url.searchParams.has('_v'));assert.equal(url.hash,'#'+tab);assert.deepEqual(f.items.find(b=>b.view==='suscripciones').scrolls,[{block:'nearest'}]);});
}
for(const abiertos of [false,true])for(const view of ['diario','bajaspanel','impacto','retencion','suscripciones']){
 const f=fixture('retencion',abiertos,'?view='+view);await f.run('showApp()');
 t(`retención conserva arranque con ${view}, objetivos ${abiertos}`,()=>{const expected=abiertos?'objetivos':['retencion','suscripciones'].includes(view)?'suscripciones':'llamadas';assert.equal(f.items.find(b=>b.classList.active)?.view,expected);assert(f.get('content').src.startsWith(views[expected]));});
}
for(const view of ['okrs','atc']){const f=fixture('admin',true,'?view='+view);await f.run('showApp()');t(`sin botón pero accesible por enlace: ${view}`,()=>{assert(!buttons.some(b=>b.view===view));assert(f.get('content').src.startsWith(views[view]));});}
t('navegación directa retención conserva Fallos de pago',()=>{const f=fixture('retencion');f.run('nav("retencion",document.querySelector(\'[data-view="retencion"]\'))');assert.equal(f.items.find(b=>b.classList.active)?.view,'suscripciones');assert.match(f.get('content').src,/^\/suscripciones.*#fallos$/);});
t('grupos con separación de 2px sin prioridad sobre display:none inline',()=>{const rule=html.match(/\.sb-nav \[role="group"\]\{([^}]*)\}/)?.[1];assert(rule);assert.match(rule,/(?:^|;)display:flex;/);assert.match(rule,/(?:^|;)flex-direction:column;/);assert.match(rule,/(?:^|;)gap:2px;/);assert.doesNotMatch(rule,/!important/);});
t('nav con scroll, pie sin encoger y controles accesibles conservados',()=>{assert.match(html,/\.sb-nav\{[^}]*min-height:0;[^}]*overflow-y:auto;/);assert.match(html,/\.sb-brand,\.sb-org,\.sb-user\{flex-shrink:0;/);assert.match(html,/id="navToggle"[^>]*title="Abrir menú" aria-label="Abrir menú"/);assert.match(html,/class="nav-collapse"[^>]*title="Ocultar menú" aria-label="Ocultar menú"/);assert.match(script,/classList.toggle\('nav-hidden'\)/);});


for(const view of ['retencion','bajas','fallos','marcador','incidencias','cupido','encuestas']){
 const f=fixture('marketing',false,'?view='+view,'#'+view);await f.run('showApp()');assert(f.get('content').src.startsWith(views.metrics));
 assert(f.items.filter(b=>b.style.display!=='none').every(b=>['metrics','quiz','luna','suscripciones'].includes(b.view)));
 t('marketing no abre por enlace '+view,()=>{});
}

for(const role of ['marketing','retencion','operaciones','equipo']){
 const f=fixture(role,false,'?view=encuestas');await f.run('showApp()');
 assert.equal(f.items.find(b=>b.view==='encuestas').style.display,'none');
 assert.ok(!f.get('content').src.startsWith(views.encuestas));
}
assert.equal(views.encuestas,'/encuestas?embed=1');

for(const view of ['retencion','bajas'])for(const method of ['nav','load']){const f=fixture('retencion');f.run(`${method}('${view}')`);assert.equal(new URL(f.get('content').src,'https://x').hash,view==='bajas'?'#clientas':'#fallos');}
for(const role of ['admin','marketing','retencion']){const f=fixture(role);f.run('aplicarPermisos()');const group=f.blocks.find(b=>b.members.has(f.items.find(i=>i.view==='suscripciones')));assert.equal(group.heading,role==='retencion'?'Atención al cliente y retención':'Analítica');assert.equal(f.get('subscription-label').textContent,role==='marketing'?'Suscripciones':'Suscripciones y fallos de pago');}

t('enlaces nav/load de retención y ubicación del botón por rol',()=>{});
console.log(`\n${ok} OK · 0 KO`);
