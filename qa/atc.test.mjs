import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const html=await readFile(new URL('../atc/index.html',import.meta.url),'utf8');
async function render(kpis,selected='bad'){
 const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',clientWidth:900,clientHeight:300,setAttribute(){},getBoundingClientRect(){return {left:0,width:900};}});return elements.get(id);};
 const data={ok:true,generado_at:'2026-12-23',meses:[{mes:'2026-12'}],kpis};
 const hashes=[];const context={window:{},location:{hostname:'localhost',search:'?demo=1',hash:'#kpi='+selected,pathname:'/atc/'},localStorage:{getItem(){return '';}},history:{replaceState(a,b,h){hashes.push(h);}},URLSearchParams,document:{getElementById:get},fetch:async()=>({ok:true,status:200,json:async()=>data})};
 runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);await new Promise(r=>setImmediate(r));return {get,context,hashes};
}
const good={id:'healthy',nombre:'Objetivo sano',persona:'equipo',unidad:'%',meta:{valor:80,sentido:'min'},serie:[{mes:'2026-12',valor:85}],diario:[{dia:'2026-12-23',valor:85,n:17,d:20}]};
for(const [name,change] of [['empty diario',{diario:[]}],['missing diario',{diario:undefined}],['empty serie',{serie:[]}],['missing serie',{serie:undefined}],['missing meta',{meta:undefined}],['null meta',{meta:null}],['null values',{diario:[{dia:'2026-12-23',valor:null}]}],['null records',{diario:[null],serie:[null]}],['source error',{error:'Fuente temporalmente no disponible'}]])test(name+' isolates selected KPI',async()=>{const {get}=await render([{...good,id:'bad',nombre:'KPI incompleto',...change},good]);assert.match(get('app').innerHTML,/Objetivo sano/);assert.match(get('app').innerHTML,/Sin datos hoy|Sin dato|Pocos casos|Sin objetivo|Fuente temporalmente no disponible/);assert.doesNotMatch(get('status').textContent,/Error al cargar/);});
test('unknown hash selects first KPI',async()=>{const {hashes,get}=await render([good],'unknown');assert.match(hashes.at(-1),/kpi=healthy/);assert.doesNotMatch(get('status').textContent,/Error al cargar/);});
test('card and detail exceptions stay local',async()=>{const malformed={...good,id:'bad',meta:{valor:80,sentido:'min'},diario:[{dia:'2026-12-23',valor:{valueOf(){throw Error('render failure');}}}]};const {get}=await render([malformed,good]);assert.match(get('app').innerHTML,/Objetivo sano/);assert.match(get('app').innerHTML,/Sin datos hoy/);assert.doesNotMatch(get('status').textContent,/Error al cargar/);});
test('orden, distancia min/max y objetivos en meta al final',async()=>{
 const k=(id,v)=>({...good,id,nombre:id,serie:[{valor:v,d:20}]});const {get}=await render([k('en-meta',90),k('cerca',59),k('lejos',20),{...k('dias',5),unidad:'días',meta:{valor:2,sentido:'max'}}],'');const h=get('app').innerHTML;
 assert.ok(h.indexOf('data-kpi="lejos"')<h.indexOf('data-kpi="cerca"'));assert.ok(h.indexOf('data-kpi="cerca"')<h.indexOf('data-kpi="en-meta"'));assert.match(h,/1 de 4 objetivos en meta/);assert.match(h,/faltan 21 pts/);assert.match(h,/hay que bajar 3 días/);assert.match(h,/width:40%/);assert.doesNotMatch(h,/<article/);
});
test('fila y titular usan el mes aunque el diario sea distinto',async()=>{
 const {get}=await render([{...good,serie:[{valor:45,d:20,en_curso:true}],diario:[{dia:'2026-12-23',valor:38,d:20}]}],'healthy');const h=get('app').innerHTML;assert.match(h,/<strong>45 %<\/strong>/);assert.match(h,/class="answer">Este mes 45 %/);assert.match(h,/mes en curso/);assert.match(h,/media móvil 28 días/);assert.doesNotMatch(h,/Vamos a/);
});
test('pocos casos y sin datos quedan grises y fuera del recuento',async()=>{
 const {get}=await render([good,{...good,id:'pocos',serie:[{valor:20,n:1,d:4}]},{...good,id:'vacio',serie:[{valor:null}]}],'');const h=get('app').innerHTML;assert.match(h,/1 de 1 objetivos en meta/);assert.match(h,/Pocos casos \(4\)/);assert.match(h,/Sin dato aún/);assert.match(h,/progress neutral/);
});
test('TrustScore global muestra total de opiniones y no usa ese n como muestra mensual',async()=>{
 for(const n of [1075,4]){const {get}=await render([{...good,id:'trustpilot_global',unidad:'de 5',meta:{valor:4.5,sentido:'min'},serie:[{valor:4.3,n,d:0,en_curso:true}]}],'trustpilot_global');const h=get('app').innerHTML;assert.match(h,/<strong>4,3 de 5<\/strong>/);assert.match(h,/Este mes 4,3 de 5/);assert.match(h,new RegExp(n+' opiniones en total'));assert.match(h,/0 de 1 objetivos en meta/);assert.doesNotMatch(h,/Pocos casos/);assert.match(h,/TrustScore diario/);}
});
test('detalle conserva la pantalla, vuelve a objetivos y ofrece periodos naturales',async()=>{
 const {get,context}=await render([good],'healthy');assert.match(html,/← Volver a objetivos/);assert.match(get('rangos').innerHTML,/Este mes.*Trimestre/);assert.doesNotMatch(get('rangos').innerHTML,/30 días|90 días/);
 const hoy=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'}),mes=hoy.slice(0,7),inicio=hoy.slice(0,4)+'-'+String(Math.floor((+hoy.slice(5,7)-1)/3)*3+1).padStart(2,'0')+'-01';
 context.fixture={diario:[{dia:inicio,valor:1},{dia:mes+'-01',valor:2},{dia:hoy,valor:3},{dia:'2000-01-01',valor:4}]};
 const mensual=runInNewContext('dias=30;serie(fixture)',context);assert.ok(mensual.every(v=>v.dia>=mes+'-01'));
 const trimestral=runInNewContext('dias=90;serie(fixture)',context);assert.equal(trimestral[0].dia,inicio);assert.equal(trimestral.some(v=>v.dia==='2000-01-01'),false);
});
