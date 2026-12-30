import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../retencion/index.html',import.meta.url),'utf8');
function setup(){
 const els={desde:{value:'2026-10-01'},hasta:{value:'2026-10-31'},cuerpo:{innerHTML:''}};
 const c={document:{getElementById:id=>els[id]},fetch:()=>{throw Error('Sin red');},API_BAJAS:'https://local',token:'test',esc:s=>String(s).replaceAll('<','&lt;'),construirResumen(){}};
 const fn=source.slice(source.indexOf('async function cargarConversion('),source.indexOf('// Completa el teléfono'));
 const render=source.slice(source.indexOf('function notaRecuperacion()'),source.indexOf('// Controles del listado'));
 const hero=source.slice(source.indexOf('function colRescateCarme()'),source.indexOf('// Construye el resumen combinando'));
 runInNewContext('let CONV=null, RECUP_VERSION=0, TAB="conversion";'+fn+render+hero,c);
 return {c,els,run:code=>runInNewContext(code,c)};
}
const datos=()=>({whatsapp:{entraron:10,pagaron:4,pagaron_sin_contacto:3,pagaron_equipo:1,sin_cobro:5,sin_contrato:1,respondieron:2,por_toque:[{toque:1,enviados:10}],pagaron_tras:{1:4}},equipo:{confirmadas:2,sin_confirmar:3,cobro_manual:1,actualizar_pago:1},ventana:{desde:'2026-10-01'},cobros_desde:'2026-10-05'});
test('cifras reales, barras proporcionales, notas y tabla',()=>{
 const s=setup();s.c.datos=datos();s.run('CONV=datos');const h=s.run('renderConversion()');
 for(const text of ['Recuperadas por el equipo','con cobro confirmado','3 apuntadas','4</b> pagaron · 40%','1 sin poder comprobar','width:30%','Pagaron tras este toque','Los cobros disponibles empiezan','Las últimas aún pueden pagar.'])assert(h.includes(text),text);
 assert(!h.includes('Monday'));assert(!h.includes('proxy'));
});
test('error no pinta cero',async()=>{
 const s=setup();s.c.fetch=async()=>({ok:false,json:async()=>({error:'fallo'})});await s.run('cargarConversion("2026-10-01","2026-10-31")');
 const h=s.run('heroRecuperacion()+renderConversion()');assert(h.includes('No disponible ahora'));assert(!/>0</.test(h));
});
test('descarta respuesta vieja al cambiar periodo',async()=>{
 const s=setup(),pending=[];s.c.fetch=()=>new Promise(resolve=>pending.push(resolve));
 const a=s.run('cargarConversion("2026-10-01","2026-10-31")');
 s.els.desde.value='2026-11-01';s.els.hasta.value='2026-11-30';const b=s.run('cargarConversion("2026-11-01","2026-11-30")');
 const nuevo=datos();nuevo.equipo.confirmadas=77;pending[1]({ok:true,json:async()=>nuevo});await b;
 pending[0]({ok:true,json:async()=>datos()});await a;assert.equal(s.run('CONV.equipo.confirmadas'),77);
});
test('petición única con token y periodo; contenido escapado',async()=>{
 const s=setup();let calls=0;
 s.c.fetch=async(url,opts)=>{calls++;assert.equal(url,'https://local/api/dashboard/fallos-recuperados');assert.equal(opts.method,'POST');assert.equal(opts.headers.Authorization,'Bearer test');assert.deepEqual(JSON.parse(opts.body),{desde:'2026-10-01',hasta:'2026-10-31'});return {ok:true,json:async()=>datos()};};
 await s.run('cargarConversion("2026-10-01","2026-10-31")');assert.equal(calls,1);
 s.c.datos=datos();s.c.datos.whatsapp.por_toque[0].toque='<img src=x>';s.run('CONV=datos');assert(!s.run('renderConversion()').includes('<img'));
});
test('al llegar los apuntes del equipo se recalcula el resumen',()=>{
 const f=source.slice(source.indexOf('async function cargarGestiones()'),source.indexOf('function histGestiones'));
 assert(f.indexOf('conciliarDesenlaces()')>0&&f.indexOf('construirResumen()')>f.indexOf('conciliarDesenlaces()'));
});
