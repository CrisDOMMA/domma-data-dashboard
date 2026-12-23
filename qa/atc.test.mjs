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
