import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {aggregateLuna} from '../../LUNA-WEB/lib/quiz-agregado.js';
const html=readFileSync(new URL('../quiz/index.html',import.meta.url),'utf8');
const plain=v=>JSON.parse(JSON.stringify(v));
function dom(){
 const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{style:{},textContent:'',innerHTML:'',parentElement:{hidden:false,style:{}}});return elements.get(id);};
 return {get,elements,document:{getElementById:get,querySelectorAll:()=>[]}};
}
test('sintaxis de los scripts modificados',()=>{
 for(const name of ['index.html','suscripciones/index.html','quiz/index.html','impacto/index.html']){
  const source=readFileSync(new URL('../'+name,import.meta.url),'utf8');
  for(const m of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))assert.doesNotThrow(()=>new vm.Script(m[1],{filename:name}));
 }
});
test('renderLuna: filas y agregado dan exactamente las mismas cifras y gráficos; pocos limpia gráficos',()=>{
 const source=html.slice(html.indexOf('function renderLuna(rows)'),html.indexOf('</script>',html.indexOf('function renderLuna(rows)')));
 const fixture=Array.from({length:20},(_,i)=>({edad:i%3?40+i:null,has_email:i%2,archetype:i%2?'a':'b',menstrual:i%2?'regular':'nada',symptoms_json:i%3?'["sueno","peso","peso"]':'mal',products_json:i%2?'["equilibrio","calma"]':'null'}));
 function render(rows){const d=dom(),charts={};const c=vm.createContext({...d,rows,_lunaCharts:{},_lunaChart:(id,config)=>charts[id]=plain(config),LUNA_ARQUETIPO_LABELS:{},LUNA_SINTOMA_LABELS:{},LUNA_MENS_LABELS:{},LUNA_PRODUCT_LABELS:{},palette:[],defaultOpts:{},AZUL:'azul',ROSA:'rosa',ROSA_OSC:'oscuro',AZUL_MED:'medio'});vm.runInContext(source+';renderLuna(rows)',c);return {c,d,charts};}
 const a=render(fixture),b=render(aggregateLuna(fixture));assert.deepEqual(a.charts,b.charts);for(const id of ['lunaTotal','lunaEdad','lunaEmail','lunaSintomas'])assert.equal(a.d.get(id).textContent,b.d.get(id).textContent,id);
 let destroyed=0;b.c._lunaCharts.chart={destroy(){destroyed++;}};vm.runInContext('renderLuna({total:9,pocos:true})',b.c);assert.equal(destroyed,1);assert.equal(b.d.get('lunaTotal').textContent,'9');assert.equal(b.d.get('lunaUpdated').textContent,'Pocos datos para desglosar');assert.equal(b.d.get('lunaEdad').textContent,'—');
});
test('marketing elimina descargas del DOM y downloadLunaCsv no consulta nada',async()=>{
 const start=html.indexOf('let lunaSoloLectura = false;'),end=html.indexOf('async function loadFunnel',start);
 // El bloque termina antes de cambiar de filtro del funnel.
 const code=html.slice(start,end>start?end:html.indexOf('async function loadLuna()',start));
 let calls=0;const controls=[{textContent:'Descargar CSV',matches:()=>true,remove(){this.removed=true;}},{textContent:'Descargar Excel completo',matches:()=>false,remove(){this.removed=true;}},{textContent:'Otro enlace',matches:()=>false,remove(){this.removed=true;}}];
 const c=vm.createContext({localStorage:{getItem:()=> 'marketing'},document:{querySelectorAll:()=>controls},lunaFetch:async()=>{calls++;throw Error('No descargar');},console});
 vm.runInContext(code,c);await vm.runInContext('downloadLunaCsv()',c);assert.equal(calls,0);assert.equal(controls[0].removed,true);assert.equal(controls[1].removed,true);assert.equal(controls[2].removed,undefined);
});
test('un 403 no abre login y no impide pintar otras respuestas de LUNA',async()=>{
 const d=dom(),c=vm.createContext({...d,fetch:async()=>({status:403}),localStorage:{getItem:()=> 'token'}});
 const source=html.slice(html.indexOf('let sesionCaducada='),html.indexOf('// Pasos clave del funnel'));
 vm.runInContext(source,c);await vm.runInContext('lunaFetch("https://local")',c);assert.equal(vm.runInContext('sesionCaducada',c),false);assert.equal(d.get('loginOverlay').style.display,undefined);
 const code=html.slice(html.indexOf('async function loadLuna()'),html.indexOf('// Compras REALES del quiz'));
 const painted=[];Object.assign(c,{LUNA_ENDPOINT:'export',LUNA_FUNNEL_ENDPOINT:'funnel',LUNA_COMPRAS_ENDPOINT:'compras',LUNA_FUENTES_ENDPOINT:'fuentes',FUNNEL_POR:'source',funnelPorQuery:()=>'',renderLuna:()=>painted.push('export'),renderLunaFunnel:()=>painted.push('funnel'),renderLunaCompras:()=>painted.push('compras'),renderFunnelFuentes:()=>painted.push('fuentes')});
 vm.runInContext('lunaFetch=async url=>({ok:!url.startsWith("export"),json:async()=>({ok:true})})',c);vm.runInContext(code,c);await vm.runInContext('loadLuna()',c);assert.deepEqual(painted,['funnel','compras','fuentes']);
});
test('impacto sin n/e/m oculta buscador y no pinta Personas',()=>{
 const source=readFileSync(new URL('../impacto/index.html',import.meta.url),'utf8');const code=source.slice(source.indexOf('let D ='),source.indexOf('async function cargar()'));
 const d=dom(),c=vm.createContext({...d});vm.runInContext(code,c);vm.runInContext("barras=()=>{};D={solo_lectura:true,hoy:'2026-12-28',desde:'2026-08-01',cambio:'2026-11-12',eventos:[{d:'2026-12-01',t:'baja_form'}],contratos:[],bajas_dia:{},resenas:[]};Q='nombre';pinta()",c);
 assert.equal(d.get('q').parentElement.style.display,'none');assert.equal(vm.runInContext('Q',c),'');assert.equal(d.get('app').innerHTML.includes('<h2>Personas</h2>'),false);assert.equal(d.get('app').innerHTML.includes('undefined'),false);
});
test('marketing no ve el botón Publi (su panel está cerrado) y no puede abrirlo por URL',()=>{
 const code=html.slice(html.indexOf('function selectQuiz(choice){'),html.indexOf("window.addEventListener('message'",html.indexOf('function selectQuiz(choice){')));
 const abrir=role=>{let quitado=false;const nodo=()=>({hidden:false,append(){},setAttribute(){}});
  const c=vm.createContext({quizChoice:'both',quizPeriod:'30',quizFrame:null,quizDemo:false,URL,location:{href:'https://x.test/quiz',origin:'https://x.test'},history:{replaceState(){}},localStorage:{getItem:()=>role},document:{getElementById:nodo,createElement:nodo,querySelectorAll:()=>[],querySelector:()=>({remove(){quitado=true;}})},markQuizPeriod(){},syncQuizDates(){},loadLuna(){},loadTogether(){}});
  vm.runInContext(code,c);vm.runInContext("selectQuiz('publi')",c);return [quitado,c.quizChoice];};
 assert.deepEqual(abrir('marketing'),[true,'both']);assert.deepEqual(abrir('admin'),[false,'publi']);
});
