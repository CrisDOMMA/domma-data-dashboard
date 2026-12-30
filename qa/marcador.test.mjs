#!/usr/bin/env node
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../marcador/index.html',import.meta.url),'utf8');
const hub=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
let ok=0;
function t(n,f){f();ok++;console.log('  ✅ '+n);}
const cero=()=>({salvadas:0,bajas_canceladas:0,bienvenidas:0,bienvenidas_no_contesta:0,coach:0,cobros_marcados:0,cobros_validados:0,impagos_cancelados:0,compra_unica_suscritas:0,gestiones:0});
const semanas=[{lunes:'2026-11-16',domingo:'2026-11-22',en_curso:false},{lunes:'2026-11-23',domingo:'2026-11-29',en_curso:false},{lunes:'2026-11-30',domingo:'2026-12-06',en_curso:true}];
const D={ok:true,generado_at:'2026-12-01T10:00:00Z',semanas,personas:[{agente:'Carme <prueba>',semanas:{'2026-11-16':{...cero(),salvadas:22,gestiones:22},'2026-11-23':{...cero(),salvadas:55,bajas_canceladas:11,bienvenidas:98,coach:15,gestiones:179},'2026-11-30':cero()}}],sin_atribuir:{'2026-11-23':{cobros_validados:1}},definiciones:{salvadas:'Casos distintos'}};
const elementos=new Map();const el=id=>{if(!elementos.has(id))elementos.set(id,{innerHTML:'',value:'',textContent:'',disabled:true,hidden:true,setAttribute(){},appendChild(){}});return elementos.get(id);};
let copiado='',peticiones=[];
const sandbox={URLSearchParams,Date,console,location:{hash:'',pathname:'/marcador',search:'?embed=1'},localStorage:{getItem(){return 'jwt-falso';}},history:{replaceState(){}},navigator:{clipboard:{async writeText(t){copiado=t;}}},document:{getElementById:el,querySelectorAll:()=>[],createElement:()=>({setAttribute(){},focus(){},select(){},style:{}})},fetch:async(url,init)=>{peticiones.push({url,init});return {ok:true,status:200,json:async()=>D};}};
vm.createContext(sandbox);vm.runInContext(script,sandbox);await new Promise(r=>setImmediate(r));
const run=s=>vm.runInContext(s,sandbox);
t('carga solo marcador con el JWT existente y body vacío',()=>{assert.equal(peticiones.length,1);assert(peticiones[0].url.endsWith('/api/dashboard/marcador'));assert.equal(peticiones[0].init.headers.Authorization,'Bearer jwt-falso');assert.equal(peticiones[0].init.body,'{}');});
t('elige última semana completa aunque la actual esté presente',()=>assert.equal(el('semana').value,'2026-11-23'));
t('números, anterior, porcentaje y escape del nombre',()=>{const s=el('app').innerHTML;assert(s.includes('>55<')&&s.includes('semana anterior: 22')&&s.includes('83%'));assert(s.includes('Carme &lt;prueba&gt;'));assert(!s.includes('>Cobros marcados<'));});
t('muestra solo las cifras con algún valor en la ventana y orden fijo',()=>assert.equal(run('metricasPersona(D.personas[0]).map(m=>m[0]).join(",")'),'salvadas,bajas_canceladas,bienvenidas,coach'));
t('texto de status en plano, semana y comparación',()=>assert.equal(run('textoStatus(D.personas[0],1)'),'Tu semana (23–29 nov), según CUPIDO:\n· 55 bajas salvadas (la semana anterior, 22)\n· 11 bajas que se fueron\n· 98 bienvenidas hechas\n· 15 sesiones coach'));
await run('copiar(D.personas[0],1,null,document.getElementById("feedback-0"))');
t('botón copia al portapapeles y confirma',()=>{assert(copiado.includes('55 bajas salvadas'));assert.equal(el('feedback-0').textContent,'Copiado');});
t('semana sin registros, cifras cero y sin porcentaje inventado',()=>{el('semana').value='2026-11-30';run('pinta()');assert(el('app').innerHTML.includes('Sin gestiones en CUPIDO esta semana'));assert.equal(run('porcentaje(D.personas[0].semanas["2026-11-30"])'),'—');});
t('etiquetas entre meses y años',()=>{assert.equal(run('etiqueta({lunes:"2026-11-30",domingo:"2026-12-06"})'),'30 nov–6 dic');assert.equal(run('etiqueta({lunes:"2026-12-28",domingo:"2027-01-03"})'),'28 dic 2026–3 ene 2027');});
t('desplegables, definiciones y cobros sin atribuir',()=>{assert(html.includes('Últimas semanas')&&html.includes('Qué cuenta cada cifra'));assert(el('definicionesLista').innerHTML.includes('Casos distintos'));assert.equal(el('definiciones').hidden,false);});
t('histórico con hasta seis semanas y aviso en curso',()=>assert(script.includes('Math.max(0,i-5)')&&script.includes('(en curso)')));
t('hub enlaza marcador sin dar acceso a retención ni operaciones',()=>{assert(!hub.includes('data-view="marcador"')&&hub.includes("marcador:'/marcador?embed=1'")&&hub.includes("marcador:'equipo'"));const permisos=hub.match(/const ROLE_VIEWS = (.*);/)[1];assert(!permisos.includes('marcador'));});
for(const [nombre,token,status,esperado] of [['sin sesión','',200,'No hay sesión'],['401','jwt',401,'no tienes permiso'],['error HTTP','jwt',500,'No se han podido cargar']]){
 sandbox.localStorage.getItem=()=>token;await run('token=localStorage.getItem("domma_analytics_token")');sandbox.fetch=async()=>({ok:status===200,status});await run('cargar()');t(nombre,()=>assert(el('app').innerHTML.includes(esperado)));
}
console.log(`\n${ok} OK · 0 KO`);
