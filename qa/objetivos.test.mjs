import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../objetivos/index.html',import.meta.url),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
class El {
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.attributes={};this.textContent='';}
 append(...els){this.children.push(...els);}
 replaceChildren(...els){this.children=[...els];this.textContent='';}
 setAttribute(k,v){this.attributes[k]=v;}
 get text(){return this.textContent+this.children.map(v=>v.text??String(v)).join(' ');}
}
const k={id:'nuevas',nombre:'Clientas <img onerror=x>',unidad:'nº',personas:['julia'],q1:2190,q2:2910,q3:3630,q4:4350,anio:13100,como_se_mide:'<script>evil()</script>',fuente:'BI',hoy_inicial:'1.236',actualizado:'2026-12-27T06:30Z',progreso:{valor:1236,objetivo:2190,estado:'arranque'},anual:{valor:null}};
async function render({status=200,data={ok:true,arranque:true,persona:'julia',kpis:[k],dia_a_dia:[]},reject=false,search='?embed=1',hash='',rango='trimestre'}={}) {
 const elements=new Map(),storage=new Map();const get=id=>{if(!elements.has(id))elements.set(id,new El('div'));return elements.get(id);};const context={document:{getElementById:get,createElement:tag=>new El(tag),createElementNS:(ns,tag)=>new El(tag)},location:{hash,search,pathname:'/objetivos/'},history:{replaceState(){}},localStorage:{getItem:k=>storage.get(k)||'fixture',setItem:(k,v)=>storage.set(k,v)},AbortSignal,URLSearchParams,Intl,Date,fetch:async()=>{if(reject)throw Error('offline');return {status,ok:status===200,json:async()=>data};}};
 runInNewContext(script.replace("vista='trimestre'",'vista='+JSON.stringify(rango)),context);await new Promise(r=>setImmediate(r));return {get,context,storage};
}
test('arranque, saludo y texto de API tratado como texto',async()=>{const {get}=await render();assert.equal(get('saludo').text,'Hola, Julia');assert.match(get('frase').text,/1 de enero/);assert.match(get('tarjetas').text,/Clientas <img/);assert.ok(!('innerHTML' in get('tarjetas')));assert.match(get('tarjetas').text,/Q1 en firme/);assert.match(get('tarjetas').text,/Punto de partida/);});
for(const [status,texto] of [[401,/Vuelve a entrar/],[403,/Aún no está abierto/]])test('vacío '+status,async()=>{const {get}=await render({status});assert.match(get('estado').text,texto);assert.equal(get('tarjetas').children.length,0);});
test('red: botón reintentar',async()=>{const {get}=await render({reject:true});assert.match(get('estado').text,/Reintentar/);assert.equal(typeof get('estado').children[0].onclick,'function');});
test('token de hash y modo embed',async()=>{const {storage}=await render({hash:'#token=test-token'});assert.equal(storage.get('domma_analytics_token'),'test-token');assert.ok(!html.includes('innerHTML'));});
test('admin ve selector, resumen, vacantes y formulario; persona individual no',async()=>{const {get}=await render({data:{todo:true,personas:['julia'],vacantes:[{nombre:'CRM',objetivos:['420 Q1']}],kpis:[k],dia_a_dia:[],salud:[]}});assert.match(get('selector').text,/Negocio/);assert.match(get('resumen').text,/Julia/);assert.match(get('manual').text,/Añadir dato manual/);assert.match(get('vacantes').text,/Sin responsable todavía/);const individual=await render();assert.equal(individual.get('manual').children.length,0);assert.equal(individual.get('vacantes').children.length,0);});
test('hub oculta menú hasta acceso ok, rol equipo y timeout',()=>{const hub=readFileSync(new URL('../index.html',import.meta.url),'utf8');assert.match(hub,/data-view="objetivos" style="display:none"/);assert.match(hub,/equipo: \['objetivos'\]/);assert.match(hub,/role==='equipo'/);assert.match(hub,/api\/objetivos\/acceso/);assert.match(hub,/AbortSignal.timeout\(4000\)/);});
function descendants(el){return [el,...el.children.flatMap(v=>v instanceof El?descendants(v):[])];}
test('Julia tiene selector de tres personas sin Todas ni formulario',async()=>{
 const {get}=await render({data:{todo:false,persona:'julia',personas:['julia','esther','lucrezia'],kpis:[k],dia_a_dia:[],salud:[]}});assert.match(get('selector').text,/Julia.*Esther.*Lucrezia/);assert.doesNotMatch(get('selector').text,/Todo el equipo|Carme|Martina|Valentina/);assert.equal(get('manual').children.length,0);
});
test('arranque sin barra, histórico calculado y meta mensual orientativa',async()=>{
 const {get}=await render({data:{persona:'julia',arranque:true,kpis:[{...k,agregacion:'suma',sentido:'min',unidad:'',ultimos_3_meses:{valor:1236},progreso:{valor:277,objetivo:2190,arranque:true,estado:'arranque'}}]}});assert.match(get('tarjetas').text,/277/);assert.match(get('tarjetas').text,/Meta enero a marzo: 2\.190 \(unas 730 al mes\)/);assert.match(get('tarjetas').text,/De septiembre a noviembre: 1\.236/);assert.equal(descendants(get('tarjetas')).some(e=>e.attributes.role==='meter'),false);
});
for(const dia of ['2026-12-31','2027-01-01','2027-01-15','2027-01-31'])test('SVG diario accesible '+dia,async()=>{
 const arranque=dia<'2027',datos=[{dia:dia.slice(0,7)+'-01',valor:3},{dia:dia.slice(0,7)+'-02',valor:4}];
 const {get}=await render({rango:'mes',data:{persona:'julia',arranque,kpis:[{...k,unidad:'',diario:datos,progreso:{arranque,hoy:dia,inicio:'2027-01-01',fin:'2027-04-01',transcurridos:+dia.slice(8),total:90,objetivo:2190,estado:arranque?'arranque':'al_ritmo',valor:7}}]}});
 const els=descendants(get('tarjetas')),svg=els.find(e=>e.tag==='svg');assert.ok(svg);assert.ok(svg.attributes['aria-label']);assert.ok(els.some(e=>e.tag==='title'));assert.match(get('tarjetas').text,/Ayer: .*Últimos 7 días/);assert.equal(els.some(e=>e.attributes['stroke-dasharray']),!arranque);
});
test('resto: tres fotos dan línea; dos fotos usan meses con cifras',async()=>{
 for(const n of [2,3]){const {get}=await render({data:{persona:'carme',kpis:[{...k,id:'mensual_mes3',historial:Array.from({length:n},(_,i)=>({dia:'2027-01-0'+(i+1),valor:50+i})),serie:[{mes:'2026-11',valor:55},{mes:'2026-12',valor:58}]}]}});const els=descendants(get('tarjetas'));assert.equal(els.some(e=>e.tag==='polyline'),n===3);assert.equal(els.some(e=>e.tag==='rect'),n===2);}
});
test('Todas agrupa por persona y cada fila abre esa persona',async()=>{
 const {get}=await render({data:{todo:true,personas:['julia'],kpis:[k],dia_a_dia:[],salud:[]}});assert.equal(get('tarjetas').children.length,0);const button=descendants(get('resumen')).find(e=>e.tag==='button');assert.ok(button);assert.equal(typeof button.onclick,'function');assert.match(get('resumen').text,/Punto de partida/);
});
test('manual adapta número o texto sin pedir número para países',async()=>{
 const {get}=await render({data:{todo:true,personas:['julia'],kpis:[k]}});const els=descendants(get('manual')),select=els.find(e=>e.tag==='select'),num=els.find(e=>e.type==='number');select.value='paises';select.onchange();assert.equal(num.required,false);assert.equal(num.disabled,true);const text=els.find(e=>e.tag==='input'&&e.maxLength===200);assert.equal(text.required,true);select.value='amazon';select.onchange();assert.equal(num.required,true);assert.equal(text.required,false);assert.equal(num.attributes['aria-label'],'Euros');
});
test('Tu día a día muestra tarjetas pequeñas',async()=>{const {get}=await render({data:{persona:'carme',kpis:[],dia_a_dia:[{nombre:'Respuestas',unidad:'%',serie:[{valor:80}]}]}});assert.ok(descendants(get('diario')).some(e=>e.tag==='article'&&e.className==='mini'));});
test('hub marketing y pestaña inicial condicionada por acceso',async()=>{
 const hub=readFileSync(new URL('../index.html',import.meta.url),'utf8');const roleViews=hub.match(/const ROLE_VIEWS = (.*);/)[1];assert.deepEqual(JSON.parse(JSON.stringify(runInNewContext('('+roleViews+')'))).marketing,['objetivos','metrics']);
 const fn=hub.slice(hub.indexOf('async function showApp()'),hub.indexOf('// Menú lateral plegable'));
 for(const role of ['admin','marketing','retencion','operaciones','equipo'])for(const abierto of [true,false]){let loaded;const button={classList:{add(){},remove(){}}},ctx={renovarSesion:async()=>{},comprobarObjetivos:async()=>abierto,document:{getElementById:()=>({style:{},classList:{add(){}}}),querySelectorAll:()=>[],querySelector:()=>button},localStorage:{getItem:key=>key==='domma_role'?role:null},location:{search:'',hash:''},URLSearchParams,ROLE_VIEWS:runInNewContext('('+roleViews+')'),VIEWS:{metrics:'',objetivos:''},aplicarPermisos:()=>role==='admin'||role==='marketing'?'metrics':role==='equipo'?'objetivos':'incidencias',load:v=>{loaded=v;}};runInNewContext(fn+';this.result=showApp()',ctx);await ctx.result;assert.equal(loaded,abierto&&['retencion','operaciones','equipo'].includes(role)?'objetivos':ctx.aplicarPermisos());}
});
test('unidades y separador español, sin nº ni multiplicador',async()=>{
 const {context}=await render();assert.equal(runInNewContext('formato(1.21,{id:"conversion",unidad:"%"})',context),'1,21 %');assert.equal(runInNewContext('formato(.62,{unidad:"€"})',context),'0,62 €');assert.equal(runInNewContext('formato(19000,{unidad:"€"})',context),'19.000 €');assert.equal(runInNewContext('formato(2190,{unidad:""})',context),'2.190');
});
test('Negocio es vista inicial admin con north star y cuatro objetivos; equipo sin north star',async()=>{
 const {get}=await render({data:{todo:true,personas:['julia','carme'],north_star:{nombre:'Mujeres con un plan DOMMA activo',valor:2372,meta:7150},kpis:[{...k,objetivo:1}],salud:[],vacantes:[]}});
 assert.match(get('resumen').text,/Mujeres con un plan DOMMA activo.*2\.372.*7\.150.*4\.778/);
 for(const nombre of ['1. Crecimiento digital','2. Experiencia de clienta','3. Nuevos canales digitales','4. Innovación'])assert.ok(get('resumen').text.includes(nombre));
 assert.match(get('selector').text,/Negocio.*Julia.*Carme/);assert.equal(get('tarjetas').children.length,0);
 const individual=await render();assert.doesNotMatch(individual.get('resumen').text,/Mujeres con un plan/);assert.doesNotMatch(individual.get('selector').text,/Negocio/);
});
test('Lo que lo mueve contiene hijos y desgloses dentro del OKR, con enlace de detalle y metas anuales',async()=>{
 const data={persona:'carme',kpis:[{...k,id:'mensual_mes3',hijos:[{id:'emails_ayuda_resueltos',nombre:'Solicitudes resueltas',unidad:'%',serie:[{mes:'2026-12',valor:80,n:8,d:10}],meta:{valor:80,sentido:'min'}}],desgloses:[{id:'seo',nombre:'SEO',serie:[],q1:160,meta_2027:880}]}]};
 const {get}=await render({data,rango:'mes'});assert.match(get('tarjetas').text,/Meta de 2027.*Lo que lo mueve.*Solicitudes resueltas.*8 de 10 · Meta: 80 %.*SEO.*Sin dato.*Meta: 160/);
 const links=descendants(get('tarjetas')).filter(e=>e.tag==='a');assert.ok(links.some(e=>e.href==='/atc/?embed=1#kpi=emails_ayuda_resueltos'));
 assert.equal(get('diario').children.length,0);
});
test('Trimestre de referencia usa meses y no finge cobertura diaria de octubre y noviembre',async()=>{
 const {get}=await render({data:{persona:'julia',arranque:true,kpis:[{...k,agregacion:'suma',sentido:'min',diario:[{dia:'2026-12-01',valor:10}],serie:[{mes:'2026-10',valor:398},{mes:'2026-11',valor:413},{mes:'2026-12',valor:277}],progreso:{valor:1088,hoy:'2026-12-27',arranque:true,objetivo:2190,estado:'arranque'}}]}});
 assert.match(get('referencia').text,/octubre a diciembre/);assert.match(get('periodos').text,/Este mes.*Trimestre/);assert.equal(descendants(get('tarjetas')).filter(e=>e.tag==='rect').length,3);assert.doesNotMatch(get('tarjetas').text,/Ayer:/);
});
test('Avisos en Negocio muestra solo salud fuera de rango',async()=>{
 const {get}=await render({data:{todo:true,personas:['carme'],kpis:[],salud:[{id:'bien',nombre:'Salud en meta',serie:[{valor:4.7}],meta:{valor:4.5,sentido:'min'}},{id:'mal',nombre:'Salud fuera',serie:[{valor:4.3}],meta:{valor:4.5,sentido:'min'}}]}});assert.match(get('salud').text,/Avisos.*Salud fuera/);assert.doesNotMatch(get('salud').text,/Salud en meta/);
});
