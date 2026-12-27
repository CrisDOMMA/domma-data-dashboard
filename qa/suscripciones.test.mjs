#!/usr/bin/env node
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../suscripciones/index.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
let ok=0;
function t(n,f){f();ok++;console.log('  ✅ '+n);}
class El{
 constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.events={};this.hidden=false;this.textContent='';this.loads=0;}
 append(el){this.children.push(el);}
 setAttribute(k,v){this.attributes[k]=v;}
 addEventListener(k,f){this.events[k]=f;}
 focus(){this.focused=true;}
 scrollIntoView(options){assert.equal(this.attributes['aria-selected'],'true');this.scrolls??=[];this.scrolls.push({...options});}
 set src(v){this.url=v;this.loads++;}
 get src(){return this.url;}
}
function fixture({hash='',saved,search='',hostname='hub.example',token='jwt',brokenStorage=false,withoutScroll=false}={}){
 const elements=new Map(),storage=new Map([['domma_analytics_token',token],['domma_subs_tab',saved]]),events={};
 const get=id=>{if(!elements.has(id))elements.set(id,new El('div'));return elements.get(id);};
 const location={hash,search,hostname,origin:'https://'+hostname,pathname:'/suscripciones'};
 const context={URL,URLSearchParams,location,document:{getElementById:get,createElement:tag=>{const el=new El(tag);if(withoutScroll)el.scrollIntoView=undefined;return el;}},localStorage:{getItem:k=>{if(brokenStorage)throw Error('blocked');return storage.get(k);},setItem:(k,v)=>{if(brokenStorage)throw Error('blocked');storage.set(k,v);}},history:{replaceState(a,b,url){location.hash=new URL(url,location.origin).hash;}},window:{addEventListener:(k,f)=>events[k]=f}};
 vm.runInNewContext(script,context);
 const buttons=get('pestanas').children,panels=get('paneles').children;
 return {get,storage,location,buttons,panels,active:()=>buttons.find(b=>b.attributes['aria-selected']==='true').id.slice(4),click:id=>buttons.find(b=>b.id==='tab-'+id).events.click(),key:(id,key)=>{let prevented=false;buttons.find(b=>b.id==='tab-'+id).events.keydown({key,preventDefault(){prevented=true;}});return prevented;},hash:id=>{location.hash='#'+id;events.hashchange();}};
}
const ids=['dia','bajas','impacto','fallos'];
const textos=['Día a día','Bajas: quién y por qué','Impacto de la baja nueva','Fallos de pago'];
const rutas=['/diario?embed=1','/bajas-panel?embed=1','/impacto?embed=1','/retencion?embed=1'];
const ayudas=['Qué pasa cada día: altas, renovaciones, bajas y pausas. Cuenta clientas.','Quién se va y por qué, mes a mes. Cuenta contratos, no clientas: la cifra puede no coincidir con Día a día.','Si la baja sin llamada (desde el 12-nov-2026) mueve las bajas.','Cobros que han fallado: dinero en riesgo y a quién llamar.'];
t('cuatro pestañas accesibles, textos y rutas exactas',()=>{const f=fixture();assert.equal(f.buttons.length,4);ids.forEach((id,i)=>{const b=f.buttons[i],p=f.panels[i];assert.equal(b.textContent,textos[i]);assert.equal(b.attributes.role,'tab');assert.equal(b.attributes['aria-controls'],p.id);assert.equal(p.attributes.role,'tabpanel');assert.equal(p.attributes['aria-labelledby'],b.id);f.click(id);assert.equal(p.children[0].src,rutas[i]);assert.equal(p.children[0].title,textos[i]+' · Suscripciones');});assert.match(html,/role="tablist"/);assert.match(html,/aria-live="polite"/);});
for(const [nombre,opts,active] of [['defecto',{},'dia'],['almacenada',{saved:'bajas'},'bajas'],['hash precede almacenamiento',{hash:'#impacto',saved:'bajas'},'impacto'],['hash inválido',{hash:'#token=evil',saved:'fallos'},'dia'],['almacenamiento inválido',{saved:'evil'},'dia'],...ids.map(id=>['hash '+id,{hash:'#'+id},id])])t('inicio '+nombre,()=>{const f=fixture(opts);assert.equal(f.active(),active);assert.equal(f.panels.flatMap(p=>p.children).length,1);assert.equal(f.location.hash,'#'+active);});
t('cambio actualiza ARIA, hidden, ayuda, hash y almacenamiento sin recargar',()=>{const f=fixture(),primero=f.panels[0].children[0];ids.forEach((id,i)=>{f.click(id);assert.equal(f.active(),id);assert.equal(f.get('ayuda').textContent,ayudas[i]);assert.equal(f.location.hash,'#'+id);assert.equal(f.storage.get('domma_subs_tab'),id);f.panels.forEach((p,j)=>assert.equal(p.hidden,i!==j));f.buttons.forEach((b,j)=>assert.equal(b.tabIndex,i===j?0:-1));});f.click('dia');assert.equal(f.panels[0].children[0],primero);assert.equal(primero.loads,1);assert.equal(f.panels.flatMap(p=>p.children).length,4);});
t('hashchange válido e inválido',()=>{const f=fixture();f.hash('fallos');assert.equal(f.active(),'fallos');f.hash('<script>');assert.equal(f.active(),'dia');});
for(const hostname of ['localhost','hub.example'])t('propaga sello y demo en '+hostname,()=>{const f=fixture({hostname,search:'?embed=1&_v=123%26abc&demo=1&token=ignorado'});ids.forEach((id,i)=>{f.click(id);const url=new URL(f.panels[i].children[0].src,'https://'+hostname);assert.equal(url.searchParams.get('_v'),'123&abc');assert.equal(url.searchParams.get('demo'),hostname==='localhost'?'1':null);assert.equal(url.searchParams.get('token'),null);assert.equal(url.searchParams.get('embed'),'1');});});
t('demo solo con valor 1 y localhost; sin sello no se inventa',()=>{const f=fixture({hostname:'localhost',search:'?demo=0'});const url=new URL(f.panels[0].children[0].src,'https://localhost');assert.equal(url.searchParams.has('demo'),false);assert.equal(url.searchParams.has('_v'),false);});
for(const opts of [{token:''},{brokenStorage:true}])t('sin sesión no crea iframes, incluso al navegar',()=>{const f=fixture(opts);ids.forEach(f.click);assert.equal(f.panels.flatMap(p=>p.children).length,0);assert.equal(f.get('sesion').hidden,false);assert.equal(f.get('pestanas').hidden,true);assert.equal(f.get('ayuda').hidden,true);assert.match(html,/No hay sesión\. Entra desde el <a href="\/">Data Hub<\/a>\./);});
t('teclado derecha, izquierda, Inicio y Fin con foco y vuelta circular',()=>{const f=fixture();for(const [from,key,to] of [['dia','ArrowRight','bajas'],['bajas','ArrowLeft','dia'],['dia','ArrowLeft','fallos'],['fallos','ArrowRight','dia'],['dia','End','fallos'],['fallos','Home','dia']]){assert.equal(f.key(from,key),true);assert.equal(f.active(),to);assert.equal(f.buttons[ids.indexOf(to)].focused,true);}assert.equal(f.key('dia','Escape'),false);});
t('embed conserva h1 para lectores, sin embed es visible; sin fetch ni HTML dinámico',()=>{assert.equal(fixture({search:'?embed=1'}).get('titulo').className,'sr-only');assert.equal(fixture().get('titulo').className,undefined);assert.match(html,/<h1 id="titulo">Suscripciones<\/h1>/);assert.doesNotMatch(script,/innerHTML|fetch\s*\(/);assert.match(html,/min-height:44px/);assert.match(html,/@media\(max-width:639px\)/);assert.match(html,/overflow-x:auto/);});
t('activa visible al iniciar desde hash o memoria y al cambiar',()=>{for(const opts of [{hash:'#fallos'},{saved:'impacto'}]){const f=fixture(opts);assert.equal(f.get('pestanas').hidden,false);assert.equal(f.get('ayuda').hidden,false);const active=f.buttons.find(b=>b.id==='tab-'+f.active());assert.deepEqual(active.scrolls,[{block:'nearest',inline:'nearest'}]);f.click('bajas');assert.deepEqual(f.buttons[1].scrolls,[{block:'nearest',inline:'nearest'}]);f.hash('fallos');assert.deepEqual(f.buttons[3].scrolls.at(-1),{block:'nearest',inline:'nearest'});}assert.equal(fixture({hash:'#fallos',withoutScroll:true}).active(),'fallos');});
t('reserva el ancho de negrita con el mismo texto de cada pestaña',()=>{const f=fixture();f.buttons.forEach((b,i)=>assert.equal(b.attributes['data-texto'],textos[i]));assert.match(html,/\[role="tab"\]::after\{content:attr\(data-texto\);font-weight:700;height:0;visibility:hidden;display:block\}/);});
t('la barra hace scroll propio a cualquier ancho, no solo en móvil',()=>{const base=html.split('@media')[0];assert.match(base,/\[role="tablist"\]\{[^}]*overflow-x:auto/);assert.match(base,/\[role="tab"\]\{flex-shrink:0/);});
console.log(`\n${ok} OK · 0 KO`);
