import {PUESTO_ID,VACANTES} from '../../domma-atc/src/objetivos.js';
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
 get text(){return (this.textContent+this.children.map(v=>v.text??String(v)).join(' ')).replace(/\s+/g,' ');}
}
const k={id:'nuevas',nombre:'Clientas <img onerror=x>',unidad:'nº',personas:['julia'],q1:2190,q2:2910,q3:3630,q4:4350,anio:13100,como_se_mide:'<script>evil()</script>',fuente:'BI',hoy_inicial:'1.236',actualizado:'2026-12-27T06:30Z',progreso:{valor:1236,objetivo:2190,estado:'arranque'},anual:{valor:null}};
async function render({status=200,data={ok:true,arranque:true,persona:'julia',kpis:[k],dia_a_dia:[]},reject=false,search='?embed=1',hash='',rango='trimestre',okrs=async()=>({ok:true,json:async()=>({vistas:{}})}),signals=AbortSignal,now=null}={}) {
 const elements=new Map(),storage=new Map(),requests=[];const Clock=now?class extends Date{constructor(...a){super(...(a.length?a:[now]));}}:Date;const get=id=>{if(!elements.has(id))elements.set(id,new El('div'));return elements.get(id);};const context={document:{getElementById:get,createElement:tag=>new El(tag),createElementNS:(ns,tag)=>new El(tag)},location:{hash,search,pathname:'/objetivos/'},history:{replaceState(){}},localStorage:{getItem:k=>storage.get(k)||'fixture',setItem:(k,v)=>storage.set(k,v)},AbortSignal:signals,URLSearchParams,Intl,Date:Clock,fetch:async(url,options)=>{if(url.endsWith('/api/okrs'))return okrs(url,options);requests.push(JSON.parse(options.body));if(reject)throw Error('offline');return {status,ok:status===200,json:async()=>({...data,...(data.todo?{puesto:PUESTO_ID}:{})})};}};
 runInNewContext(script.replace("vista='trimestre'",'vista='+JSON.stringify(rango)),context);await new Promise(r=>setImmediate(r));return {get,context,storage,requests};
}
test('arranque, saludo y texto de API tratado como texto',async()=>{const {get}=await render();assert.equal(get('saludo').text,'Hola, Julia');assert.match(get('frase').text,/primer trimestre de 2027/);assert.match(get('tarjetas').text,/Clientas <img/);assert.ok(!('innerHTML' in get('tarjetas')));assert.match(get('tarjetas').text,/Q1 en firme/);assert.match(get('tarjetas').text,/Punto de partida/);});
for(const [status,texto] of [[401,/Vuelve a entrar/],[403,/Aún no está abierto/]])test('vacío '+status,async()=>{const {get}=await render({status});assert.match(get('estado').text,texto);assert.equal(get('tarjetas').children.length,0);});
test('red: botón reintentar',async()=>{const {get}=await render({reject:true});assert.match(get('estado').text,/Reintentar/);assert.equal(typeof get('estado').children[0].onclick,'function');});
test('token de hash y modo embed',async()=>{const {storage}=await render({hash:'#token=test-token'});assert.equal(storage.get('domma_analytics_token'),'test-token');assert.ok(!html.includes('innerHTML'));});
test('admin ve selector, resumen, vacantes y formulario; persona individual no',async()=>{const {get}=await render({data:{todo:true,personas:['julia'],vacantes:[{nombre:'CRM',objetivos:['420 Q1']}],kpis:[k],dia_a_dia:[],salud:[]}});assert.match(get('selector').text,/Negocio/);assert.match(get('resumen').text,/Julia/);assert.match(get('manual').text,/Añadir dato manual/);assert.match(get('resumen').text,/I\+D Manager/);assert.doesNotMatch(get('resumen').text,/sin responsable todavía/);assert.equal(get('vacantes').text,'');const individual=await render();assert.equal(individual.get('manual').children.length,0);assert.equal(individual.get('vacantes').children.length,0);});
test('hub oculta menú hasta acceso ok, rol equipo y timeout',()=>{const hub=readFileSync(new URL('../index.html',import.meta.url),'utf8');assert.match(hub,/data-view="objetivos" style="display:none"/);assert.match(hub,/equipo: \['objetivos'\]/);assert.match(hub,/role==='equipo'/);assert.match(hub,/api\/objetivos\/acceso/);assert.match(hub,/AbortSignal.timeout\(4000\)/);});
function descendants(el){return [el,...el.children.flatMap(v=>v instanceof El?descendants(v):[])];}
test('Julia tiene selector de tres personas sin Todas ni formulario',async()=>{
 const {get}=await render({data:{todo:false,persona:'julia',personas:['julia','esther','lucrezia'],kpis:[k],dia_a_dia:[],salud:[]}});assert.match(get('selector').text,/Julia.*Esther.*Lucrezia/);assert.doesNotMatch(get('selector').text,/Todo el equipo|Carme|Martina|Valentina/);assert.equal(get('manual').children.length,0);
});
test('arranque con barra y referencia calculada',async()=>{
 const {get}=await render({data:{persona:'julia',arranque:true,kpis:[{...k,agregacion:'suma',sentido:'min',unidad:'',ultimos_3_meses:{valor:1236},progreso:{valor:277,objetivo:2190,arranque:true,estado:'arranque'}}]}});assert.match(get('tarjetas').text,/277/);assert.match(get('tarjetas').text,/Hoy 277.*oct–dic.*Meta ene–mar: 2\.190/);assert.match(get('tarjetas').text,/De septiembre a noviembre: 1\.236/);assert.equal(descendants(get('tarjetas')).some(e=>e.attributes.role==='meter'),false);
});
for(const dia of ['2026-12-31','2027-01-01','2027-01-15','2027-01-31'])test('SVG diario accesible '+dia,async()=>{
 const arranque=dia<'2027',datos=[{dia:dia.slice(0,7)+'-01',valor:3},{dia:dia.slice(0,7)+'-02',valor:4}];
 const {get}=await render({rango:'mes',data:{persona:'julia',arranque,kpis:[{...k,unidad:'',diario:datos,serie:arranque?[{mes:'2026-12',valor:7}]:[],progreso:{arranque,hoy:dia,inicio:'2027-01-01',fin:'2027-04-01',transcurridos:+dia.slice(8),total:90,objetivo:2190,estado:arranque?'arranque':'al_ritmo',valor:7}}]}});
 const els=descendants(get('tarjetas')),svg=els.find(e=>e.tag==='svg');assert.ok(svg);assert.ok(svg.attributes['aria-label']);assert.ok(els.some(e=>e.tag==='title'));if(arranque)assert.doesNotMatch(get('tarjetas').text,/Ayer:/);else assert.match(get('tarjetas').text,/Ayer: .*Últimos 7 días/);assert.equal(els.some(e=>e.attributes['stroke-dasharray']),!arranque);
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
test('Mi día a día muestra indicadores en filas',async()=>{const {get}=await render({data:{persona:'carme',kpis:[],dia_a_dia:[{nombre:'Respuestas',unidad:'%',serie:[{valor:80}]}]}});assert.ok(descendants(get('diario')).some(e=>e.tag==='div'&&e.className?.split(' ').includes('ind')));});
test('hub marketing y pestaña inicial condicionada por acceso',async()=>{
 const hub=readFileSync(new URL('../index.html',import.meta.url),'utf8');const roleViews=hub.match(/const ROLE_VIEWS = (.*);/)[1];assert.deepEqual(JSON.parse(JSON.stringify(runInNewContext('('+roleViews+')'))).marketing,['objetivos','metrics','quiz','luna','suscripciones']);
 const fn=hub.slice(hub.indexOf('async function showApp()'),hub.indexOf('// Menú lateral plegable'));
 for(const role of ['admin','marketing','retencion','operaciones','equipo'])for(const abierto of [true,false]){let loaded;const button={classList:{add(){},remove(){}}},ctx={renovarSesion:async()=>{},comprobarObjetivos:async()=>abierto,document:{getElementById:()=>({style:{},classList:{add(){}}}),querySelectorAll:()=>[],querySelector:()=>button},localStorage:{getItem:key=>key==='domma_role'?role:null},location:{search:'',hash:''},URLSearchParams,EN_SUSCRIPCIONES:runInNewContext('('+hub.match(/const EN_SUSCRIPCIONES=(.*);/)[1]+')'),ROLE_VIEWS:runInNewContext('('+roleViews+')'),VIEWS:{metrics:'',objetivos:''},aplicarPermisos:()=>role==='admin'||role==='marketing'?'metrics':role==='equipo'?'objetivos':'incidencias',load:v=>{loaded=v;}};runInNewContext(fn+';this.result=showApp()',ctx);await ctx.result;assert.equal(loaded,abierto&&['retencion','operaciones','equipo'].includes(role)?'objetivos':ctx.aplicarPermisos());}
});
test('unidades y separador español, sin nº ni multiplicador',async()=>{
 const {context}=await render();assert.equal(runInNewContext('formato(1.21,{id:"conversion",unidad:"%"})',context),'1,21 %');assert.equal(runInNewContext('formato(.62,{unidad:"€"})',context),'0,62 €');assert.equal(runInNewContext('formato(19000,{unidad:"€"})',context),'19.000 €');assert.equal(runInNewContext('formato(2190,{unidad:""})',context),'2.190');
});
test('Negocio es vista inicial admin con north star y cuatro objetivos; equipo sin north star',async()=>{
 const {get}=await render({data:{todo:true,personas:['julia','carme'],north_star:{nombre:'Mujeres con un plan DOMMA activo',valor:2372,meta:7150},kpis:[{...k,objetivo:1}],salud:[],vacantes:[]}});
 assert.match(get('resumen').text,/Mujeres con un plan DOMMA activo.*Hay que multiplicar por 3.*2\.372.*7\.150/);
 for(const nombre of ['Crecimiento digital','Experiencia de clienta','Nuevos canales digitales','Innovación'])assert.ok(get('resumen').text.includes(nombre));
 assert.match(get('selector').text,/Negocio.*Julia.*Carme/);assert.equal(get('tarjetas').children.length,0);
 const individual=await render();assert.doesNotMatch(individual.get('resumen').text,/Mujeres con un plan/);assert.doesNotMatch(individual.get('selector').text,/Negocio/);
});
test('Hijos y desgloses pasan al tercer bloque con detalle propio',async()=>{
 const data={persona:'carme',kpis:[{...k,id:'mensual_mes3',hijos:[{id:'emails_ayuda_resueltos',nombre:'Solicitudes resueltas',unidad:'%',serie:[{mes:'2026-12',valor:80,n:8,d:10}],meta:{valor:80,sentido:'min'}}],desgloses:[{id:'seo',nombre:'SEO',serie:[],q1:160,meta_2027:880}]}]};
 const {get}=await render({data,rango:'mes'});assert.doesNotMatch(get('tarjetas').text,/Lo que lo mueve|Solicitudes resueltas/);assert.match(get('diario').text,/Mi día a día.*Solicitudes resueltas.*Hoy 80 %.*Meta 80 %.*8 de 10.*SEO.*Falta el dato/);
 assert.equal(descendants(get('diario')).filter(e=>e.tag==='a').length,0);
 assert.equal(descendants(get('diario')).filter(e=>e.tag==='summary'&&e.text==='Ver detalle').length,2);
});
test('Trimestre de referencia usa meses y no finge cobertura diaria de octubre y noviembre',async()=>{
 const {get}=await render({data:{persona:'julia',arranque:true,kpis:[{...k,agregacion:'suma',sentido:'min',diario:[{dia:'2026-12-01',valor:10}],serie:[{mes:'2026-10',valor:398},{mes:'2026-11',valor:413},{mes:'2026-12',valor:277}],progreso:{valor:1088,hoy:'2026-12-27',arranque:true,objetivo:2190,estado:'arranque'}}]}});
 assert.equal(get('referencia').text,'');assert.equal(get('periodos').children.length,0);assert.equal(descendants(get('tarjetas')).filter(e=>e.tag==='rect').length,3);assert.doesNotMatch(get('tarjetas').text,/Ayer:/);
});
test('Salud en Negocio visible, agrupada y fuera de rango primero',async()=>{
 const salud=[{id:'bien',nombre:'Salud en meta',valor:4.7,umbral:4.5,estado:'en_rango',area:'Clienta',responsable:'Carme'},{id:'mal',nombre:'Salud fuera',valor:4.3,umbral:4.5,estado:'fuera',area:'Clienta',responsable:'Carme',que_hacer:'Revisar el servicio'}];
 const {get}=await render({data:{todo:true,personas:['carme'],kpis:[],salud}});
 assert.match(visible(get('salud')),/health metrics.*Carme.*Salud fuera.*Qué hacer: Revisar el servicio/);assert.match(visible(get('salud')),/Salud en meta/);
 assert.match(get('salud').text,/health metrics.*Carme.*Salud fuera.*Salud en meta/);
});

const negocio={todo:true,personas:['julia'],kpis:[{...k,id:'altas_base',nombre:'Altas de suscripción desde la base'},{...k,id:'ingreso_suscripcion',nombre:'Ingreso mensual por contrato'}],north_star:{nombre:'North star',valor:1,meta:2}};
const empresa=el=>descendants(el).find(e=>(e.className||'').includes('facturacion'));
test('pareja estable con carga, error y reintento; Producto último solo admin',async()=>{
 let calls=0;const {get,context}=await render({data:negocio,okrs:async()=>{if(++calls===1)throw Error();return {ok:true,json:async()=>({vistas:{okr_facturacion_neta:[{ym:'2027-01',total:300}]}})};}});
 assert.match(empresa(get('resumen')).text,/Facturación neta del trimestre.*Julia.*Reintentar/);
 const pareja=get('resumen').children[0];assert.equal(pareja.children.length,2);
 descendants(empresa(get('resumen'))).find(e=>e.text==='Reintentar').onclick();await new Promise(r=>setImmediate(r));assert.equal(calls,2);assert.match(empresa(get('resumen')).text,/Hoy 300 €/);assert.equal(pareja.children.length,2);
 assert.equal(get('selector').children.at(-1).text,'I+D Manager');assert.doesNotMatch(get('resumen').text,/Resultados de empresa/);
 runInNewContext("seleccion='julia';pintar({todo:true,persona:'julia',kpis:[],north_star:{nombre:'Planes',valor:2372,meta:7150}})",context);assert.equal(get('tarjetas').children[1].children.length,2);assert.equal(calls,2);
 const individual=await render({data:{persona:'julia',kpis:[],north_star:{nombre:'Planes',valor:2372,meta:7150}},okrs:()=>{throw Error('No debe pedirse');}});assert.match(individual.get('tarjetas').text,/Planes/);assert.doesNotMatch(individual.get('selector').text,/I\+D Manager/);assert.equal(empresa(individual.get('tarjetas')),undefined);
 assert.match(html,/@media\(min-width:640px\)\{.pareja/);assert.match(html,/font-size:36px!important/);
});
test('I+D reutiliza Negocio con tres OKR completos, metas únicas y responsables enlazados',async()=>{
 const data={...negocio,puesto:PUESTO_ID,vacantes:VACANTES,salud:[{id:'cogs',responsable:PUESTO_ID.nombre,estado:'sin_dato',nombre:'COGS'}]};
 const {get,context}=await render({data});const innovacion=get('resumen').children.at(-1);assert.doesNotMatch(innovacion.text,/sin responsable todavía/);assert.match(innovacion.text,/Clientas nuevas con productos de 2027.*Meta 1.160 en 2027: el 5 % de las clientas nuevas en abril–junio, el 10 % en julio–septiembre y el 15 % en octubre–diciembre.*Todavía no ha empezado.*Productos nuevos lanzados.*Meta 3 lanzamientos en 2027. Se revisa al activar cada producto.*Todavía no ha empezado.*Valoración a 60 días.*Meta 4,5 de 5.*Todavía no ha empezado/);assert.doesNotMatch(get('resumen').text,/Coste por producto/);assert.equal(get('vacantes').text,'');
 const cards=innovacion.children.filter(e=>e.tag==='article');assert.equal(cards.length,5);for(const c of cards.filter(c=>!c.text.includes('Cristina')&&!c.text.includes('Se mide desde abril'))){assert.equal(descendants(c).filter(e=>e.tag==='button'&&e.text===PUESTO_ID.nombre).length,1);assert.equal(clase(c,'cifra-valor').length,0);assert.doesNotMatch(c.text,/Q[1-4]|Meta de 2027/);}
 const link=descendants(innovacion).find(e=>e.tag==='button'&&e.text===PUESTO_ID.nombre);link.onclick();assert.equal(runInNewContext('seleccion',context),'id');
 context.fixture=data;runInNewContext("seleccion='id';pintar(fixture)",context);assert.equal(get('saludo').text,'Objetivos de I+D Manager');assert.equal(get('frase').text,'Puesto sin nombre todavía.');assert.equal(get('tarjetas').children.filter(e=>e.tag==='article').length,4);assert.match(get("diario").text,/Coste por producto/);assert.doesNotMatch(get("diario").text,/I\+D Manager/);assert.match(get('salud').text,/COGS/);assert.equal(get('resumen').text,'');
});
test('coste envío sigue en Día a día de Valentina y nunca en Negocio',async()=>{
 const envio={id:'coste_envio',nombre:'Coste por envío',personas:['valentina'],objetivo:2,meta_2027:2.99,unidad:'€',sentido:'max',agregacion:'ultimo',serie:[{mes:'2026-12',valor:3.5}]};
 const {get}=await render({data:{persona:'valentina',kpis:[],dia_a_dia:[envio]}});assert.equal(get('tarjetas').text,'');assert.match(get('diario').text,/Mi día a día.*Coste por envío.*Ver detalle/);
 const admin=await render({data:{...negocio,desgloses:[envio]}});assert.doesNotMatch(admin.get('resumen').text,/Coste por envío/);assert.doesNotMatch(admin.get('diario').text,/Coste por envío/);
});
test('salud agrupada en orden personal, compartida una vez y contador calculado',async()=>{
 const salud=[{id:'v',personas:['valentina'],nombre:'V',estado:'sin_dato'},{id:'nc_roas_paises',personas:['julia','lucrezia'],nombre:'Países',estado:'fuera'},{id:'c',personas:['carme'],nombre:'C',estado:'en_rango'}];
 const {get}=await render({data:{...negocio,salud}});const todos=get('salud');assert.match(todos.text,/health metrics.*Julia.*Países.*Con Lucrezia.*Carme.*Valentina/);assert.equal(descendants(todos).filter(e=>e.textContent==='Países').length,1);assert.match(html,/.grupo-salud\{background:white;border-radius:20px;overflow:hidden/);
});

const clase=(el,c)=>descendants(el).filter(e=>(e.className||'').split(' ').includes(c));
function visible(el){if(el.tag==='details')return '';return (el.textContent+el.children.map(v=>v instanceof El?visible(v):String(v)).join(' ')).replace(/\s+/g,' ');}
test('frases calculadas min, max, cumple, doble y puntos',async()=>{
 const {context}=await render();
 for(const [sentido,valor,objetivo,unidad,esperado] of [
 ['min',10,18,'','Hay que hacer el doble'],['min',0,10,'','Faltan 10'],['min',10,40,'','Hay que multiplicar por 4'],['min',.62,.8,'€','Faltan 0,18 €'],['min',69,80,'%','¡Lo estás consiguiendo!'],['min',68.85,80,'%','¡Lo estás consiguiendo!'],['max',84.6,80,'%','Hay que bajar 4,6 puntos'],['min',80,80,'%','¡Conseguido!'],['max',79,80,'%','En la zona verde']]){
 context.caso={sentido,unidad};context.p={valor,objetivo};assert.equal(runInNewContext('fraseObjetivo(caso,p)',context),esperado);
 }
});
test('barra conservada cuando más es mejor',async()=>{
 for(const [valor,width,color] of [[50,'45%','#1C296A'],[120,'100%','#027775']]){
 const {context}=await render();context.item={nombre:'Prueba',unidad:'',sentido:'min'};context.p={valor,objetivo:100};const row=runInNewContext('filaObjetivo(item,p)',context);
 assert.equal(clase(row,'raya-meta')[0].style.left,'90%');assert.equal(clase(row,'relleno')[0].style.width,width);assert.equal(clase(row,'relleno')[0].style.background,color);
 }
});
test('dos zonas a escala real, punto, extremos y aria',async()=>{
 const {context}=await render();
 for(const valor of [22.6,18,17,0,90,18.0001]){
 context.item={nombre:'Cancelaciones',unidad:'%',sentido:'max'};context.p={valor,objetivo:18};const row=runInNewContext('filaObjetivo(item,p)',context),fin=Math.max(18*1.6,valor*1.15),color=valor>18?'#EC504E':'#027775';
 assert.equal(clase(row,'relleno').length,0);assert.equal(clase(row,'zona-buena')[0].style.width,18/fin*100+'%');assert.equal(clase(row,'zona-mala')[0].style.left,18/fin*100+'%');assert.equal(clase(row,'raya-meta')[0].style.left,18/fin*100+'%');assert.equal(clase(row,'punto-hoy')[0].style.left,'clamp(9px, '+valor/fin*100+'%, calc(100% - 9px))');assert.equal(clase(row,'punto-hoy')[0].style.background,color);assert.equal(clase(row,'cifra-valor')[0].style.color,color);assert.match(row.text,/Meta 18 % o menos/);assert.match(clase(row,'medidor')[0].attributes['aria-label'],valor>18?/zona mala/:/zona buena/);
 if(valor===22.6)assert.equal(clase(row,'bajar')[0].text,'Hay que bajar 4,6 puntos');if(valor<=18)assert.equal(clase(row,'animo')[0].text,'En la zona verde');
 }
 for(const [estado,color] of [['parcial','#E7C6B9'],['fuera','#EC504E'],['en_rango','#027775']]){context.item={sentido:'max',valor:22.6,umbral:18,estado};assert.equal(clase(runInNewContext('tarjetaSalud(item)',context),'punto-hoy')[0].style.background,color);}
});
test('sin dato, meta no numérica e hitos no dibujan barra',async()=>{
 for(const [valor,objetivo,unidad,frase] of [[null,10,'','Falta el dato'],[NaN,10,'','Falta el dato'],[5,null,'','Sin meta'],[5,'Abrir Francia','hito','Abrir Francia'],[5,'Medir base','','Medir base']]){
 const {get}=await render({data:{persona:'julia',kpis:[{...k,unidad,progreso:{valor,objetivo}}]}});assert.equal(clase(get('tarjetas'),'medidor').length,0);assert.ok(visible(get('tarjetas')).includes(frase));
 }
});
test('un detalle cerrado oculta gráficos, notas, medida y actualizado',async()=>{
 const {get}=await render({data:{persona:'julia',kpis:[{...k,aviso:'Nota privada del detalle',ayuda:'Ayuda',serie:[{mes:'2026-12',valor:1}],hijos:[{id:'h',nombre:'Hijo',serie:[]}]}]}}),row=get('tarjetas').children.find(e=>e.tag==='article'),details=descendants(row).filter(e=>e.tag==='details');
 assert.equal(details.length,1);assert.ok(!details[0].open);assert.equal(details[0].children[0].text,'Ver detalle');assert.doesNotMatch(visible(row),/Ayuda|Nota privada|Actualizado|Cómo se mide|Hijo|Meta de 2027/);assert.doesNotMatch(details[0].text,/Lo que lo mueve|Hijo/);assert.match(get('diario').text,/Hijo/);
});
test('marca de ritmo solo fuera de arranque y en suma; periodo de referencia',async()=>{
 for(const sentido of ['min','max'])for(const arranque of [true,false])for(const agregacion of ['suma','ultimo']){
 const {get}=await render({data:{persona:'julia',kpis:[{...k,mes_dato:'2026-12',sentido,agregacion,progreso:{valor:30,objetivo:100,arranque,transcurridos:15,total:90}}]}}),marks=clase(get('tarjetas'),'marca-ritmo');assert.equal(marks.length,sentido!=='max'&&!arranque&&agregacion==='suma'?1:0);if(marks.length){assert.equal(marks[0].style.left,'15%');assert.equal(clase(get('tarjetas'),'etiqueta-ritmo')[0].text,'aquí deberías ir hoy');}if(arranque)assert.match(get('tarjetas').text,agregacion==='suma'?/oct–dic/:/dic/);
 }
});
test('producto: última fila con dato, metas individuales y nombres sin tildes',async()=>{
 const vistas={okr_coste_producto:[{ym:'2027-01',productos:[{producto:'Equilibrio',coste_anio:4},{producto:'Bienestar Intimo',coste_anio:3.2},{producto:'Sin meta',coste_anio:99}]},{ym:'2027-02',productos:[{producto:'Equilibrio',coste_anio:3.8},{producto:'Bienestar Íntimo',coste_anio:null}]}]};
 const {get,context}=await render({data:negocio,okrs:async()=>({ok:true,json:async()=>({vistas})})});assert.doesNotMatch(get('resumen').text,/Coste por producto|Equilibrio/);context.fixture={...negocio,puesto:PUESTO_ID,vacantes:VACANTES};runInNewContext("seleccion='id';pintar(fixture)",context);const sec=get('diario'),rows=descendants(sec).filter(e=>e.tag==='article'),equilibrio=rows.find(e=>clase(e,'nombre-objetivo')[0]?.text.includes('Equilibrio')),intimo=rows.find(e=>clase(e,'nombre-objetivo')[0]?.text.includes('Bienestar Íntimo')),sinMeta=rows.find(e=>clase(e,'nombre-objetivo')[0]?.text.includes('Sin meta'));
 assert.match(equilibrio.text,/En la zona verde.*Hoy 3,80 €.*Meta fin de 2027: 3,86 € o menos/);assert.match(intimo.text,/Hay que bajar 0,07 €.*Hoy 3,20 €.*Meta fin de 2027: 3,13 € o menos/);assert.equal(rows.filter(e=>clase(e,'nombre-objetivo')[0]?.text.includes('Bienestar')).length,1);assert.equal(clase(sinMeta,'medidor').length,0);assert.match(sinMeta.text,/Falta el dato/);assert.doesNotMatch(sec.text,/Coste medio de producto|Meta 7 € o menos/);
});
test('north star y cuatro bloques usan filas; nombre abre persona; no admin sin empresa',async()=>{
 const {get,context}=await render({data:{...negocio,kpis:[{...k,objetivo:1,personas:['julia','esther']}],north_star:{nombre:'North star',valor:2372,meta:7150}}}),res=get('resumen');
 assert.equal(clase(res.children[0],'medidor').length,1);assert.equal(clase(res.children[0],'raya-meta')[0].style.left,'90%');assert.match(res.text,/Julia.*Esther/);
 const button=descendants(res).find(e=>e.tag==='button'&&e.text===k.nombre);button.onclick();assert.equal(runInNewContext('seleccion',context),'julia');
 const individual=await render({data:{todo:false,persona:'julia',north_star:{nombre:'Secreto',valor:1,meta:2},kpis:[k]}});assert.equal(individual.get('resumen').children.length,0);assert.equal(individual.get('manual').children.length,0);assert.equal(individual.get('vacantes').children.length,0);
});

test('facturación suma Q1 y conserva la nota parcial plegada; envío máximo',async()=>{
 const vistas={okr_facturacion_neta:[{ym:'2026-12',total:999},{ym:'2027-01',total:100},{ym:'2027-02',total:200},{ym:'2027-04',total:999}],okr_coste_envio:[{ym:'2027-01',coste_envio:3.5}]};
 const {get}=await render({data:negocio,okrs:async()=>({ok:true,json:async()=>({vistas})})}),rows=descendants(empresa(get('resumen'))).filter(e=>e.tag==='article');
 assert.match(visible(rows[0]),/Hoy 300 €.*Meta ene–mar: 408.000 €/);assert.doesNotMatch(visible(rows[0]),/parcial/);assert.match(rows[0].text,/mes en curso es parcial/);assert.equal(rows.length,1);assert.doesNotMatch(empresa(get('resumen')).text,/Coste por envío/);
});

test('tres bloques en orden, títulos de dirección, vacíos ocultos y resumen salud',async()=>{
 const salud=[{id:'roturas',nombre:'Roturas',unidad:'',valor:0,umbral:0,sentido:'max',estado:'en_rango',personas:['valentina']}];
 const d={persona:'valentina',kpis:[k],salud,dia_a_dia:[{id:'coste_envio',nombre:'Coste por envío',q1:null,meta_2027:2.99,sentido:'max',unidad:'€',agregacion:'ultimo',serie:[]}]};
 for(const todo of [false,true]){const {get}=await render({data:{...d,todo}});assert.equal(get('tarjetas').children[0].text,'Objetivos (OKR)');assert.equal(get('salud').children[0].text,'Lo que no puede fallar (health metrics)');assert.equal(get('diario').children[0].text,todo?'Día a día (KPIs)':'Mi día a día (KPIs)');assert.match(get('diario').text,/Meta fin de 2027: 2,99 € o menos/);assert.equal(clase(get('diario'),'medidor').length,0);}
 assert.ok(html.indexOf('<div id="tarjetas"')<html.indexOf('<section id="salud"'));assert.ok(html.indexOf('<section id="salud"')<html.indexOf('<section id="diario"'));
 const {get}=await render({data:{persona:'valentina',arranque:false,kpis:[],salud,dia_a_dia:[]}});assert.equal(get('tarjetas').children.length,0);assert.equal(get('diario').children.length,0);assert.equal(get('frase').text,'1 de 1 en rango');assert.match(get('salud').text,/Hoy 0 · Meta 0/);assert.equal(clase(get('salud'),'medidor').length,0);
 const empty=await render({data:{persona:'esther',kpis:[],salud:[],dia_a_dia:[]}});assert.equal(empty.get('salud').children.length,0);
});
test('salud: estado escrito, periodo bajo Hoy, acción fuera de rango y detalle con gráfico',async()=>{
 const salud=['en_rango','fuera','sin_dato','parcial'].map((estado,i)=>({id:'s'+i,nombre:'Métrica <img onerror=x>',unidad:'%',valor:estado==='sin_dato'?null:40,umbral:30,sentido:'max',periodo_dato:'sep–nov',estado,que_hacer:'Revisar <b>mix</b>',fuente:'Fuente <img>',como_se_mide:'Definición <script>',actualizado:'2026-12-27',serie:[{mes:'2026-11',valor:40}]}));
 const {get}=await render({data:{persona:'julia',kpis:[],salud,dia_a_dia:[]}});const cards=get('salud').children.filter(e=>e.tag==='article');assert.equal(cards.length,4);
 for(const [i,t] of ['Fuera de rango','En rango','Dato parcial','Falta dato'].entries())assert.match(cards[i].text,new RegExp(t));
 assert.match(cards[0].text,/Qué hacer: Revisar <b>mix<\/b>/);assert.equal(cards.filter(c=>c.text.includes('Qué hacer')).length,1);
 for(const card of cards){const det=descendants(card).find(e=>e.tag==='details');assert.ok(det);assert.match(det.text,/Ver detalle.*Cómo se mide.*Fuente.*Actualizado/);assert.ok(descendants(det).some(e=>e.tag==='svg'));assert.ok(descendants(card).every(e=>!('innerHTML' in e)));}
 assert.ok(clase(cards[0],'periodo-dato').length);assert.match(html,/max-width:380px/);assert.match(html,/#salud \.estado\{font-size:13px;font-weight:500/);
});
test('manual TACoS: selector, porcentaje y límite 100',async()=>{
 const {get}=await render({data:{todo:true,personas:['julia'],kpis:[]}});const els=descendants(get('manual')),select=els.find(e=>e.tag==='select'),num=els.find(e=>e.type==='number');assert.ok(els.some(e=>e.tag==='option'&&e.value==='tacos_amazon'));select.value='tacos_amazon';select.onchange();assert.equal(num.max,'100');assert.equal(num.min,'0');assert.equal(num.attributes['aria-label'],'Porcentaje (0 a 100)');select.value='roturas';select.onchange();assert.equal(num.max,'');
});

test('los KPIs no enlazan a ATC y tienen detalle propio con solo campos disponibles',async()=>{
 const item={id:'local',nombre:'KPI local',unidad:'%',serie:[{mes:'2026-12',valor:50}],como_se_mide:'Medida <script>',fuente:'Origen <img>',actualizado:'2026-12-27'};
 const {get}=await render({data:{persona:'julia',kpis:[],dia_a_dia:[item,{id:'vacio',nombre:'Sin campos',serie:[]}]}});
 const rows=clase(get('diario'),'ind');assert.equal(rows.length,2);
 assert.equal(descendants(get('diario')).filter(e=>e.tag==='a').length,0);assert.doesNotMatch(html,/\/atc\/\?embed=1#kpi=/);
 const det=descendants(rows[0]).find(e=>e.tag==='details');assert.ok(!det.open);assert.equal(det.children[0].text,'Ver detalle');assert.ok(descendants(det).some(e=>e.tag==='svg'));assert.match(det.text,/Cómo se mide.*Medida <script>.*Fuente: Origen <img>.*Actualizado 2026-12-27/);
 assert.doesNotMatch(descendants(rows[1]).find(e=>e.tag==='details').text,/Cómo se mide|Fuente:|Actualizado/);
});

function textoDOM(el){return el.textContent+el.children.map(v=>v instanceof El?textoDOM(v):String(v)).join('');}
test('Hoy tiene span propio, espacio real y cifra separada en tarjetas y filas',async()=>{
 const {get}=await render({data:{persona:'julia',kpis:[{...k,progreso:{valor:1088,objetivo:2190}}],dia_a_dia:[{id:'p',nombre:'Plan',unidad:'%',mes_dato:'2026-09',serie:[{mes:'2026-12',valor:60,n:15,d:25}]}]}});
 for(const row of [get('tarjetas'),get('diario')]){const hoy=clase(row,'hoy')[0];assert.equal(hoy.tag,'span');assert.equal(hoy.textContent,'Hoy ');const cifra=clase(row,'cifra-valor')[0];assert.ok(cifra);assert.ok(textoDOM(row).includes('Hoy '+cifra.text));}
 assert.match(html,/\.hoy\{font:400 11px\/1\.4 'Instrument Sans',sans-serif;color:rgba\(16,22,55,\.6\)/);assert.match(html,/#salud \.estado\{font-size:13px;font-weight:500/);
});
test('sin cifra o meta numérica: estado bajo nombre y detalle último; suelto divide periodo',async()=>{
 const {get}=await render({data:{persona:'julia',kpis:[{...k,id:'amazon',progreso:{valor:null,objetivo:1}},{...k,id:'paises',unidad:'hito',progreso:{valor:null,objetivo:'Abrir país'}},{...k,id:'plan',unidad:'%',mes_dato:'2026-09',progreso:{valor:60,objetivo:null,n:15,d:25}}]}});
 for(const row of get('tarjetas').children.filter(e=>e.tag==='article')){assert.ok(row.className.includes('sin-barra'));assert.equal(row.children.at(-1).tag,'details');assert.ok(clase(row,'frase-meta').length);}
 const row=get('tarjetas').children.at(-1);assert.equal(clase(row,'cifra-valor')[0].text,'60 %');assert.equal(clase(row,'periodo-dato')[0].text,' · sep (15 de 25)');
 assert.match(html,/\.objetivo>details\{grid-row:6;align-self:end;margin-top:auto/);assert.match(html,/\.objetivo\.sin-barra \.frase-meta\{grid-column:1\/-1;grid-row:2;font:400 16px/);
});
test('health fuera mínimo coral, en rango teal y parcial nude; umbral sin dato pequeño',async()=>{
 const salud=['fuera','en_rango','parcial','sin_dato'].map((estado,i)=>({id:'s'+i,nombre:'Nombre de salud largo',unidad:'%',valor:estado==='sin_dato'?null:40,umbral:60,sentido:'min',estado}));
 const {get}=await render({data:{persona:'julia',kpis:[],salud}}),cards=get('salud').children.filter(e=>e.tag==='article');
 for(const [i,color] of ['#EC504E','#027775','#E7C6B9'].entries())assert.equal(clase(cards[i],'relleno')[0].style.background,color);
 assert.equal(clase(cards[3],'sin-dato')[0].text,'Meta 60 % o más');assert.match(html,/\.suelto\.sin-dato\{font:400 14px/);assert.doesNotMatch(html,/#salud \.nombre-objetivo:before/);
});
test('filas escritorio: detalle cerrado columna 4 fila 2, abierto ancho completo y suelto columna 2',()=>{
 assert.match(html,/@media\(min-width:760px\)/);assert.match(html,/details:not\(\[open\]\)\{grid-column:4;grid-row:2/);assert.match(html,/details\[open\]\{grid-column:1\/-1;grid-row:auto/);assert.match(html,/\.objetivo \.suelto\{grid-column:2;grid-row:1;font-size:22px/);assert.match(html,/\.objetivo>p\.small,\.objetivo>\.nota\{grid-column:1\/-1/);assert.match(html,/#referencia\{margin-bottom:0\}/);
});
test('más datos solo persona, visible al final, sin Sin meta y compatible con caché antigua',async()=>{
 const item={id:'trustpilot_nota',nombre:'Dato extra <script>',unidad:'%',serie:[{mes:'2026-12',valor:60}]};
 const {get,context}=await render({data:{persona:'carme',kpis:[],mas_datos:[item]}}),det=get('mas-datos');assert.ok(det);assert.equal(det.children[0].text,'Más datos');assert.match(det.text,/Dato extra <script>.*Hoy 60 %/);assert.doesNotMatch(det.text,/Sin meta/);assert.equal(clase(det,'ind').length,1);assert.ok(html.indexOf('<section id="mas-datos"')>html.indexOf('<section id="manual"'));
 context.fixture={todo:true,kpis:[],mas_datos:[item]};runInNewContext('pintar(fixture)',context);assert.equal(get('mas-datos').children.length,0);
 const antiguo=await render({data:{persona:'carme',kpis:[]}});assert.equal(antiguo.get('mas-datos').children.length,0);
});

test('metas invertidas y explicación solo en detalle, sin textos antiguos',async()=>{
 const {context}=await render(),explicacion='Menos es mejor: el punto tiene que estar en la zona verde.';
 assert.doesNotMatch(html,/Sobran|Máximo|máx\./);
 for(const sentido of ['min','max']){
 context.item={...k,nombre:'Prueba',unidad:'',sentido,meta_2027:100,q1:100,agregacion:'ultimo',serie:[{mes:'2026-12',valor:120}],progreso:{valor:120,objetivo:100},valor:120,umbral:100,estado:'fuera'};
 for(const fn of ['tarjeta','indicador','tarjetaSalud']){
 const row=runInNewContext(fn+'(item)',context),det=descendants(row).find(e=>e.tag==='details');
 assert.equal(clase(row,'lectura-meta')[0].text,(fn==='tarjeta'?'Meta ene–mar: ':fn==='indicador'?'Meta ene–mar: ':'Meta ' )+'100'+(sentido==='max'?' o menos':''));
 assert.equal(descendants(det).filter(e=>e.tag==='p'&&e.text===explicacion).length,sentido==='max'?1:0);assert.ok(!visible(row).includes(explicacion));assert.doesNotMatch(row.text,/Sobran|Máximo|máx\./);
 if(fn==='tarjetaSalud')assert.equal(clase(row,sentido==='max'?'punto-hoy':'relleno')[0].style.background,'#EC504E');
 if(fn==='indicador')assert.match(row.text,/Ene–mar 100 Abr–jun 2.910 Jul–sep 3.630 Oct–dic 4.350 2027 100/);
 }
 context.item.valor=null;const sinDato=runInNewContext('tarjetaSalud(item)',context);assert.equal(clase(sinDato,'sin-dato')[0].text,'Meta 100 o '+(sentido==='max'?'menos':'más'));
 assert.equal(runInNewContext('textoMeta(item,{objetivo:100})',context),sentido==='max'?'Meta 100 o menos':'100');
 }
 context.item.sentido='max';context.item.umbral=0;assert.equal(clase(runInNewContext('tarjetaSalud(item)',context),'sin-dato')[0].text,'Meta 0');assert.equal(runInNewContext('textoMeta(item,{objetivo:0})',context),'Meta 0');
});

test('periodos de OKR, salud, KPIs y meta anual',async()=>{
 const {context}=await render({now:'2027-05-10',data:{persona:'julia',arranque:false,kpis:[]}});
 for(const [q,periodo] of [[1,'ene–mar'],[2,'abr–jun'],[3,'jul–sep'],[4,'oct–dic']]){context.item={...k,progreso:{valor:10,objetivo:2190,q}};assert.equal(clase(runInNewContext('tarjeta(item)',context),'lectura-meta')[0].text,'Meta '+periodo+': 2.190');}
 context.item={...k,unidad:'%',sentido:'max',progreso:{valor:22.6,objetivo:18,q:1}};assert.equal(clase(runInNewContext('tarjeta(item)',context),'lectura-meta')[0].text,'Meta ene–mar: 18 % o menos');context.item=k;
 runInNewContext("vista='mes'",context);assert.equal(clase(runInNewContext('tarjeta(item)',context),'lectura-meta')[0].text,'Meta del mes: 2.190');
 const d={persona:'julia',arranque:true,kpis:[k],north_star:{nombre:'Planes',valor:2372,meta:7150},salud:[{nombre:'Salud',valor:22.6,umbral:18,sentido:'max',unidad:'%'}],dia_a_dia:[{nombre:'KPI',q1:80,serie:[{mes:'2026-12',valor:60}]},{id:'coste_envio',nombre:'Envío',q1:1,meta_2027:2.99,sentido:'max',unidad:'€',serie:[{mes:'2026-12',valor:3.5}]}]};
 const {get}=await render({data:d});assert.match(get('tarjetas').text,/Meta ene–mar: 7.150.*Ene–mar 2.190 Abr–jun 2.910 Jul–sep 3.630 Oct–dic 4.350 2027 13.100/);assert.match(get('salud').text,/Meta 18 % o menos/);assert.match(get('diario').text,/Meta ene–mar: 80/);assert.match(get('diario').text,/Meta fin de 2027: 2,99 € o menos/);
});
test('arranque fuerza trimestre antes de pedir; respuesta inesperada reintenta solo una vez',async()=>{
 const data={persona:'julia',arranque:true,kpis:[k]};
 const inicial=await render({rango:'mes',now:'2026-12-27',data});assert.deepEqual(inicial.requests.map(r=>r.vista),['trimestre']);assert.equal(inicial.get('periodos').children.length,0);
 const tardio=await render({rango:'mes',now:'2027-01-02',data});assert.deepEqual(tardio.requests.map(r=>r.vista),['mes','trimestre']);assert.equal(tardio.get('periodos').children.length,0);
 const enero=await render({rango:'mes',now:'2027-01-02',data:{...data,arranque:false}});assert.deepEqual(enero.requests.map(r=>r.vista),['mes']);assert.match(enero.get('periodos').text,/Este mes.*Trimestre/);
});

test('más es mejor: verde y ánimo desde el 80 % de la meta; health fuera sigue coral',async()=>{
 const {context}=await render();
 for(const [valor,color,texto] of [[79.9,'#1C296A','Faltan 20,1'],[80,'#027775','¡Lo estás consiguiendo!'],[100,'#027775','¡Conseguido!']]){
 context.item={nombre:'Prueba',unidad:'',sentido:'min'};context.p={valor,objetivo:100};const row=runInNewContext('filaObjetivo(item,p)',context);
 assert.equal(clase(row,'relleno')[0].style.background,color);assert.equal(clase(row,'frase-meta')[0].text,texto);if(valor===80)assert.match(row.text,/Faltan 20/);
 }
 context.item={nombre:'Nota',sentido:'min',valor:95,umbral:100,unidad:'%',estado:'fuera'};const s=runInNewContext('tarjetaSalud(item)',context);
 assert.equal(clase(s,'relleno')[0].style.background,'#EC504E');assert.doesNotMatch(s.text,/consiguiendo/);
});
test('todas las métricas de bajar usan zonas, nunca la barra de relleno; casos raros',async()=>{
 const {context}=await render();
 for(const id of ['cancelacion','marketing_ventas','tacos_amazon','inversion_anuncios','bajas_fallo_pago','cobros_fallidos','incidencias_dias','roturas','logistica_ventas','incidencias_100','bajas_incidencia','coste_envio']){
 context.item={id,nombre:id,unidad:'%',sentido:'max'};context.p={valor:30,objetivo:20};const row=runInNewContext('filaObjetivo(item,p)',context);
 assert.equal(clase(row,'relleno').length,0,id);assert.equal(clase(row,'punto-hoy')[0].style.background,'#EC504E',id);
 }
 for(const [valor,color] of [[0,'#027775'],[2,'#EC504E']]){context.item={id:'roturas',nombre:'Roturas',unidad:'',sentido:'max'};context.p={valor,objetivo:0};const row=runInNewContext('filaObjetivo(item,p)',context);assert.equal(clase(row,'cifra-valor')[0].style.color,color);assert.match(row.text,valor?/Hay que bajar a 0/:/En la zona verde/);assert.match(row.text,/Meta 0/);}
 context.item={id:'inversion_anuncios',nombre:'Inversión',unidad:'€',sentido:'max'};context.p={valor:100000,objetivo:153000};assert.match(runInNewContext('filaObjetivo(item,p)',context).text,/hasta 153\.000 €/);
 context.item={id:'bienvenida_registro_sin_llamada',nombre:'Sin llamada',unidad:'%',sin_meta_silenciosa:true,serie:[{mes:'2026-12',valor:8.5}]};assert.match(runInNewContext('indicador(item)',context).text,/Mejor cuanto más bajo · sin meta todavía/);
 context.item={id:'tacos_amazon',nombre:'TACoS',sentido:'max',valor:null,umbral:30,unidad:'%',estado:'sin_dato'};assert.match(runInNewContext('tarjetaSalud(item)',context).text,/Meta 30 % o menos/);
});
test('NC-ROAS: suelo 0,70 y objetivo del trimestre visibles, raya y estado',async()=>{
 const {get}=await render({data:{persona:'julia',kpis:[],salud:[{id:'nc_roas_suelo',nombre:'NC-ROAS',unidad:'€',sentido:'min',valor:.67,umbral:.7,objetivo_trimestre:.8,estado:'fuera'}]}}),row=get('salud');
 assert.match(row.text,/Hoy 0,67 €.*Mínimo: 0,70 €.*Fuera de rango.*Objetivo .*: 0,80 €/);assert.equal(clase(row,'raya-meta')[0].style.left,'90%');assert.ok(Math.abs(parseFloat(clase(row,'relleno')[0].style.width)-.67/.7*90)<1e-10);
});
test('KPIs: orden estable por dato y meta; país con meta 0 sin dato',async()=>{
 const item=(id,valor,meta)=>({id,nombre:id,unidad:'',sentido:'min',q1:meta,serie:valor==null?[]:[{mes:'2026-12',valor}]}),items=[item('sin',null,20),item('sin_meta',4,null),item('primero',5,10),item('segundo',8,12),item('paises_ventas',null,0)];
 const {get}=await render({data:{persona:'julia',kpis:[],dia_a_dia:items}}),rows=clase(get('diario'),'ind');assert.deepEqual(rows.map(r=>clase(r,'nombre-objetivo')[0].text),['primero','segundo','sin_meta','sin','paises_ventas']);
 const pais=rows.at(-1);assert.match(pais.text,/Falta el dato/);assert.doesNotMatch(pais.text,/Conseguido|Hay que bajar|zona verde/);assert.equal(clase(pais,'mal').length,0);
});
test('solo Ver detalle pliega datos; Más datos visible con filas; satisfacción anual',async()=>{
 const {get}=await render({data:{...negocio,salud:[{id:'salud',nombre:'Salud',personas:['julia'],estado:'sin_dato'}],desgloses:[{id:'segundo',nombre:'Segundo',objetivo:0,serie:[]}]}});
 for(const id of ['resumen','salud'])for(const d of descendants(get(id)).filter(e=>e.tag==='details'))assert.equal(d.children[0].text,'Ver detalle');assert.doesNotMatch(get('resumen').text,/Segundo/);
 const personal=await render({data:{persona:'carme',kpis:[],dia_a_dia:[{id:'satisfaccion',nombre:'Satisfacción',unidad:'de 5',meta_2027:4.5,serie:[]}],mas_datos:[{id:'extra',nombre:'Extra',serie:[]}]}});
 assert.match(visible(personal.get('mas-datos')),/Más datos.*Extra/);assert.match(personal.get('diario').text,/Meta fin de 2027: 4,5 de 5/);
 for(const id of ['diario','mas-datos'])for(const d of descendants(personal.get(id)).filter(e=>e.tag==='details'))assert.equal(d.children[0].text,'Ver detalle');
});
test('Innovación: Cristina sin botón solo Negocio; lanzamiento compartido con I+D',async()=>{
 const {get,context}=await render({data:{...negocio,vacantes:VACANTES}}),rows=get('resumen').children.at(-1).children.filter(e=>e.tag==='article'),cristina=rows.find(r=>r.text.includes('Cristina')),lanzamiento=rows.find(r=>r.text.includes('Se mide desde abril'));
 assert.ok(cristina);assert.equal(descendants(cristina).filter(e=>e.tag==='button').length,0);assert.match(lanzamiento.text,/Julia.*I\+D Manager/);assert.equal(clase(lanzamiento,'responsables')[0].children.length,2);
 context.fixture={...negocio,vacantes:VACANTES};runInNewContext("seleccion='id';pintar(fixture)",context);assert.doesNotMatch(get('tarjetas').text,/Recurrente que añade|Cristina/);assert.match(get('tarjetas').text,/Suscripciones activas con un producto de 2027.*Se mide desde abril/);
});

test('círculos: número, aria y paleta exacta de cada grupo; estrella inicial',async()=>{
 const {context}=await render();
 const paleta=[['#1C296A','#F7E6D3'],['#EC504E','#F7E6D3'],['#027775','#F7E6D3'],['#E4DF6D','#1C296A'],['#AC5C57','#F7E6D3']];
 for(let grupo=0;grupo<=4;grupo++){
 context.grupo=grupo;const c=runInNewContext('circulo(grupo)',context);
 assert.equal(c.text,grupo===0?'★':String(grupo));assert.match(c.attributes['aria-label'],new RegExp('^Objetivo '+grupo+': '));
 assert.ok(html.includes('.grupo-'+grupo+'{--grupo-fondo:'+paleta[grupo][0]+';--grupo-texto:'+paleta[grupo][1]+'}'));
 }
 assert.equal(runInNewContext('circulo(null)',context),null);
});
test('OKR: identidad con una pastilla por persona y fila anual visible numérica, textual o ausente',async()=>{
 const {context}=await render();
 for(const anual of [46,'Test validado y decisión en octubre',null]){
 context.item={...k,objetivo:4,personas:['julia','esther'],anio:null,meta_2027:anual};
 const row=runInNewContext('tarjeta(item)',context),fila=clase(row,'anual');
 assert.equal(clase(row,'grupo-circulo')[0].text,'4');assert.equal(clase(row,'responsables')[0].children.length,2);
 assert.equal(fila.length,anual==null?0:1);if(anual!=null){assert.equal(fila[0].children[0].text,'2027');assert.ok(fila[0].text.includes(String(anual)));assert.ok(row.children.some(e=>e.children?.includes(fila[0])));}
 assert.equal(row.children.at(-1).tag,'details');
 }
 context.item={...k,objetivo:1,meta_2027:null,anio:13100};assert.match(clase(runInNewContext('tarjeta(item)',context),'anual')[0].text,/13.100/);
});
test('atención: círculo pequeño 2 en filas y Más datos; health sin círculo ni punto en nombre',async()=>{
 const item={id:'emails_ayuda_resueltos',nombre:'Solicitudes resueltas',objetivo:2,serie:[]};
 const {get,context}=await render({data:{persona:'carme',kpis:[],dia_a_dia:[item],mas_datos:[item],salud:[{...item,estado:'fuera',que_hacer:'Revisar'}]}});
 for(const id of ['diario','mas-datos']){const c=clase(get(id),'grupo-circulo')[0];assert.equal(c.text,'2');assert.ok(c.className.includes('grupo-pequeno'));}
 assert.equal(clase(get('salud'),'grupo-circulo').length,0);assert.doesNotMatch(html,/#salud>details|#salud \.nombre-objetivo:before|grupo-salud[^{}]*\{[^}]*border[^}]*red/);
 context.item=item;assert.equal(clase(runInNewContext('indicador(item)',context),'meta-anual').length,0);
});
test('tipografía Instrument en contenido, Contax reservado al único h1 del hero',()=>{
 const css=html.match(/<style>([\s\S]*?)<\/style>/)[1];
 const usos=[...css.matchAll(/([^{}]+)\{([^{}]*Contax[^{}]*)\}/g)].filter(m=>!m[1].includes('@font-face'));
 assert.equal(usos.length,1);assert.equal(usos[0][1].trim(),'h1');assert.equal((html.match(/<h1>/g)||[]).length,1);assert.match(html,/<header class="hero"><h1>Objetivos<\/h1>/);
 assert.match(css,/h2\{font:400 36px\/1\.1 'Instrument Sans',sans-serif;color:#1C296A;letter-spacing:-.03em/);
 assert.match(css,/@media\(max-width:759px\)\{h2\{font-size:28px/);
 assert.match(css,/\.hoy\{[^}]*11px[^}]*letter-spacing:\.06em;text-transform:uppercase/);
 assert.match(css,/\.grupo-pequeno\{width:24px;height:24px;font-size:12px/);
 assert.match(css,/#selector button\[aria-pressed=true\]\{background:#1C296A;color:white/);
 assert.match(css,/#salud \.estado.mal\{background:#EC504E;color:white/);
});
test('desgloses: respeta último cerrado indicado por API, rótulo y porcentaje',async()=>{
 const indicador={id:'cobros_fallidos',nombre:'Cobros de renovación fallidos',agregacion:'ultimo',unidad:'%',mes_dato:'2026-11',sentido:'max',q1:'Medir la base',serie:[{mes:'2026-11',valor:10.26},{mes:'2026-12',valor:99}],progreso:{valor:10.26},fuente:'Shopify'};
 // La función usada por las filas comparte la selección de mes de la API.
 const ctx=await render({now:'2026-12-28T12:00Z'});ctx.context.fixture=indicador;
 assert.equal(runInNewContext('datoIndicador(fixture).valor',ctx.context),10.26);
 assert.match(runInNewContext('indicador(fixture).text',ctx.context),/10,3\s*%.*nov/);
 ctx.context.fixture={...indicador,mes_dato:null};assert.equal(runInNewContext('datoIndicador(fixture).valor',ctx.context),null);
});

test('Amazon suma por mes, conserva total incompleto y nombra el mes que falta',async()=>{
 const vistas={okr_facturacion_neta:[{ym:'2026-10',shopify:100,b2b:20,total:120},{ym:'2026-11',shopify:200,b2b:30,total:230},{ym:'2026-12',shopify:300,b2b:40,total:340}]},data={...negocio,kpis:[{id:'amazon',serie:[{mes:'2026-10',valor:10},{mes:'2026-11',valor:15}]}]};
 const {get}=await render({data,okrs:async()=>({ok:true,json:async()=>({vistas})})}),text=empresa(get('resumen')).text;
 assert.match(text,/Hoy 715 €/);assert.match(text,/Falta Amazon de diciembre\./);assert.match(text,/Shopify B2B Amazon Total/);assert.match(text,/2026-12 300 40 Falta el dato 340/);assert.match(text,/Ventas netas de la web, B2B sin IVA ni portes, y Amazon\./);
});
test('Amazon y empresa refrescan en ambos órdenes; Q1 suma meses con dato',async()=>{
 const {context}=await render({data:negocio});context.company={vistas:{okr_facturacion_neta:[{ym:'2027-01',shopify:100,b2b:20,total:120},{ym:'2027-02',total:null}]}};context.goals={...negocio,kpis:[{id:'amazon',serie:[{mes:'2027-01',valor:7}]}]};
 for(const source of ["objetivosDatos=goals;empresaDatos=company;empresaEstado='listo';pintarEmpresa();","empresaDatos=company;empresaEstado='listo';objetivosDatos=null;pintarEmpresa();pintar(goals);"]){runInNewContext(source,context);assert.match(runInNewContext('empresaSeccion.text',context),/Hoy 127 €/);}
 context.company.vistas.okr_facturacion_neta=[{ym:'2027-01',total:null}];runInNewContext("empresaDatos=company;pintarEmpresa();",context);assert.match(runInNewContext('empresaSeccion.text',context),/Falta el dato/);
});
test('Opiniones comunes: desglose, meta mensual y fuente ausente sin suma parcial',async()=>{
 const {context}=await render({now:'2027-02-01T12:00Z'});context.item={id:'opiniones_positivas',nombre:'Opiniones de 4 y 5 estrellas al mes',unidad:'nº',meta:{valor:65,sentido:'min'},q1:65,q2:65,q3:65,q4:65,serie:[{mes:'2027-01',valor:60,trustpilot:20,judgeme:40},{mes:'2027-02',valor:32,trustpilot:5,judgeme:27,en_curso:true}]};
 assert.match(runInNewContext('indicador(item).text',context),/Hoy 32.*65.*Trustpilot 5 · Judge.me 27/);
 context.item.serie[1]={mes:'2027-02',valor:null,trustpilot:5,judgeme:null,nota:'Falta una fuente de opiniones.'};const text=runInNewContext('indicador(item).text',context);assert.match(text,/Falta el dato/);assert.match(text,/Falta una fuente/);assert.doesNotMatch(text,/Hoy 60/);
});
test('Negocio pinta solo países en Nuevos canales digitales con cuatro trimestres',async()=>{
 const pais={id:'paises_ventas',nombre:'Ventas en nuevos países',q1:0,q2:11000,q3:44000,q4:77000,meta_2027:132000,unidad:'€',serie:[],aviso:'Todavía no ha empezado'};
 const {get}=await render({data:{...negocio,desgloses:[pais,{id:'paises_cac',nombre:'NO PINTAR',serie:[]}]}});const sec=get('resumen').children.find(e=>e.text.includes('Nuevos canales digitales'));
 assert.match(sec.text,/Ventas en nuevos países.*11 k€.*44 k€.*77 k€.*132 k€/);assert.match(sec.text,/Todavía no ha empezado/);assert.doesNotMatch(sec.text,/NO PINTAR|Fuente no disponible/);
});
