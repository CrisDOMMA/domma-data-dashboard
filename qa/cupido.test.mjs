#!/usr/bin/env node
/**
 * CUPIDO — test de regresión de la estación de llamadas.
 *
 *   node qa/cupido.test.mjs           → sólo lógica (offline, rápido)
 *   node qa/cupido.test.mjs --prod    → además, humo contra producción
 *
 * Extrae el CATÁLOGO y las funciones REALES de llamadas/index.html en vez de copiarlas:
 * si alguien las renombra o las mueve, el test revienta en vez de seguir validando una
 * copia vieja. Ese era el fallo de las baterías anteriores (qa_worker.mjs, qa_front.mjs).
 *
 * Qué protege: la máquina de estados de un resultado de gestión, que es donde se decide
 * si una clienta se llama, espera o se cierra. Tres bugs reales salieron de ahí:
 *   · las pagadas volvían cada mañana (y a la vez en «Contactadas»)
 *   · un ajuste de duplicada resuelto se volvía a llamar dos días después
 *   · un «cobro hecho» sin validar reaparecía en la lista de llamadas
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FICHERO = path.join(RAIZ, 'llamadas', 'index.html');
const PROD = process.argv.includes('--prod');

// ── Extracción del fuente real ────────────────────────────────────────
const HTML = fs.readFileSync(FICHERO, 'utf8');
const SRC = [...HTML.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');

/** Saca una declaración completa equilibrando su primer bloque, sea {…} o […]. */
function extraer(decl) {
  const i = SRC.indexOf(decl);
  if (i < 0) throw new Error(`No encuentro «${decl}» en llamadas/index.html — ¿lo han renombrado?`);
  const llave = SRC.indexOf('{', i), cor = SRC.indexOf('[', i);
  const abre = (cor >= 0 && (llave < 0 || cor < llave)) ? '[' : '{';
  const cierra = abre === '[' ? ']' : '}';
  let j = SRC.indexOf(abre, i), prof = 0;
  if (j < 0) throw new Error(`«${decl}» sin cuerpo`);
  for (; j < SRC.length; j++) {
    if (SRC[j] === abre) prof++;
    else if (SRC[j] === cierra && --prof === 0) return SRC.slice(i, j + 1);
  }
  throw new Error(`«${decl}» sin cerrar`);
}
/** Saca una línea suelta (arrow de una línea, Set, etc.). */
function linea(prefijo) {
  const re = new RegExp('^\\s*' + prefijo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*$', 'm');
  const m = SRC.match(re);
  if (!m) throw new Error(`No encuentro la línea «${prefijo}» — ¿la han cambiado?`);
  return m[0];
}

const PIEZAS = [
  extraer('const CATALOGO='),
  linea('const WINS='), linea('const RES_LABEL='), linea('const RES_TONE='),
  linea('const CANCELA_APPSTLE='), linea('const CIERRA='), linea('const ESPERA='),
  linea('const COBRO_HECHO='), linea('const CANCELAR='),
  linea('const TERMINAL='), linea('const nid='), linea('const hoyISO='), linea('const esc='),
  linea('const fechaCorta='),
  extraer('const EQUIPO='),
  linea('const asigDe'), linea('const duenoDe'), linea('const esMio'), linea('const sinDueno'),
  extraer('function yo'), linea('function agActual'),
  extraer('function botonesAsignacion'), extraer('function filtrarPorDueno'),
  linea('let verDe ='),
  extraer('function rebuildGEST'), extraer('function histDe'), extraer('function gestionadaHoy'),
  extraer('function casoCerrado'), extraer('function enEspera'),
  extraer('function yaRegistrada'), linea('const SALVA='), extraer('function yaSalvada'),
  extraer('function gestionadasCards'), extraer('function nivelIrse'), extraer('function compararSenales'), extraer('function prioridad'), extraer('function compraCerrada'), extraer('function fichaCompra'),
  linea('const BIENV_MAX_INTENTOS='), extraer('function diaSiguienteHabil'), extraer('function bienvenidaCerrada'), extraer('function calidadCerrada'), extraer('function tempranaCerrada'), linea('const MOTIVO_DIFICIL='), extraer('function nivelRescate'), extraer('function marcaRescate'),
  linea('const soloDig='), linea('const sinPre ='), extraer('const matchB='),
].filter(Boolean);

// Sandbox: sólo el estado que necesitan las funciones extraídas.
const sandbox = { GEST: { byC: {}, byCust: {} }, GALL: [], FSEEN: {}, ASIG: {},
  token: 'x.' + Buffer.from(JSON.stringify({ nombre: 'Valentina', email: 'compras@wearedomma.com', role: 'retencion' })).toString('base64') + '.y' };
const cargar = new Function('estado', `
  let GHIST=[];
  let { GEST, GALL, FSEEN, ASIG, token } = estado;
  const atob = b => Buffer.from(b, 'base64').toString('utf8');
  const localStorage = { getItem: () => null, setItem() {} };   // arranque limpio
  let busca = '', seccion = 'fallo';
  ${PIEZAS.join('\n')}
  return { nivelIrse, compararSenales, prioridad, compraCerrada, fichaCompra, CATALOGO, TERMINAL, CIERRA, ESPERA, COBRO_HECHO, EQUIPO,
           histDe, gestionadaHoy, casoCerrado, enEspera, yaRegistrada, yaSalvada, gestionadasCards, bienvenidaCerrada, calidadCerrada, tempranaCerrada, nivelRescate, marcaRescate, diaSiguienteHabil,
           botonesAsignacion, asigDe, duenoDe, sinDueno, esMio, agActual, filtrarPorDueno,
           verDePorDefecto: () => verDe,
           conVerDe(v){ verDe = v; },
           busca(q, caso){ busca = String(q||'').toLowerCase().trim(); return matchB(caso); },
           rebuildGEST, historial: () => GEST, recientes: () => GALL,
           set(e){ seccion=e.seccion || 'fallo'; if(e.verDe!==undefined) verDe=e.verDe; GHIST=e.GHIST || []; GEST = e.GEST || {byC:{},byCust:{}}; GALL = e.GALL || []; FSEEN = e.FSEEN || {}; ASIG = e.ASIG || {}; } };
`);
const API = cargar(sandbox);

// ── Utilidades del test ───────────────────────────────────────────────
const d = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
let ok = 0, ko = 0;
const t = (nombre, cond) => { cond ? ok++ : ko++; console.log(`  ${cond ? '✅' : '❌'} ${nombre}`); };
const bloque = n => console.log(`\n${n}`);
/** Monta el estado: gestiones de UN contrato, más recientes primero (como llega de la API). */
function conGestiones(gestiones, fseen) {
  const g = gestiones.map(x => ({ contract_id: '1', es_test: 0, contacto: 'localizada', ...x }))
                     .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const byCust={}; for(const x of g) if(x.customer_id) (byCust[String(x.customer_id)]??=[]).push(x);
  API.set({ GEST: { byC: { '1': g }, byCust }, GALL: g, FSEEN: fseen || {} });
}
const CASO = { contract_id: '1', first_seen: d(9), fecha: d(9) };
/** ¿Sale hoy en «por llamar»? (mismo filtro que render()) */
const porLlamar = c => !API.gestionadaHoy(c) && !API.yaRegistrada(c) && !API.casoCerrado(c) && !API.enEspera(c) && !API.yaSalvada(c);

// 27/11/2026 — Regresión de llamadas sin IDs y cancelaciones del episodio actual.
bloque('CIERRE — teléfono sin IDs y cancelación registrada');
const senalTelefono={tipo:'senal',phone:'+34 643 289 866',fecha:d(9)};
const llamadasTelefono=[
  {phone:'34643289866',resultado:'retenida',created_at:d(1)},
  {phone:'643 289 866',resultado:'intento_1',created_at:d(2)},
  {phone:'34643289866',tipo_caso:'coach',resultado:'coach_realizada',created_at:d(3)},
  {phone:'34643289867',resultado:'cancelacion',created_at:d(4)}
];
API.set({GALL:llamadasTelefono});
t('histDe encuentra los últimos 9 dígitos y conserva DESC', API.histDe(senalTelefono).map(g=>g.resultado).join(',')==='retenida,intento_1');
t('histDe excluye coaching', !API.histDe(senalTelefono).some(g=>g.tipo_caso==='coach'));
t('histDe excluye otro teléfono', !API.histDe(senalTelefono).some(g=>g.phone==='34643289867'));
t('histDe no usa teléfono si hay contrato', API.histDe({...senalTelefono,contract_id:'99'}).length===0);
t('histDe no usa teléfono si hay clienta', API.histDe({...senalTelefono,customer_id:'99'}).length===0);
t('histDe nunca cruza menos de 9 dígitos', API.histDe({phone:'289866'}).length===0);
t('señal sin IDs con última gestión retenida queda salvada', API.yaSalvada(senalTelefono));
// 27/11/2026 (Carme, María Isabel): una llamada posterior de fallo de pago no deshace la retención.
{
  const D={tipo:'derivada',contract_id:'1',fecha:d(9)};
  conGestiones([{tipo_caso:'fallo_pago',resultado:'pendiente_cobro',created_at:d(0)+' 12:00',contract_id:'1'},{tipo_caso:'baja',resultado:'retenida',created_at:d(1)+' 12:00',contract_id:'1'}]);
  t('derivada retenida sigue salvada tras una llamada de fallo de pago', API.yaSalvada(D));
  t('…y una tarjeta de fallo sí mira su propia llamada', !API.yaSalvada({...D,tipo:'fallo'}));
  conGestiones([{tipo_caso:'baja',resultado:'intento_1',created_at:d(0)+' 12:00',contract_id:'1'},{tipo_caso:'baja',resultado:'retenida',created_at:d(1)+' 12:00',contract_id:'1'}]);
  t('derivada: un intento de baja posterior sí la devuelve', !API.yaSalvada(D));
}
conGestiones([{resultado:'cancelacion',created_at:d(1)}]);
for(const tipo of ['derivada','baja','senal']) {
  t(`${tipo}: cancelación posterior cierra`, API.casoCerrado({contract_id:'1',tipo,fecha:d(2)}));
  t(`${tipo}: cancelación del mismo día cierra`, API.casoCerrado({contract_id:'1',tipo,fecha:d(1)}));
  t(`${tipo}: cancelación anterior no cierra`, !API.casoCerrado({contract_id:'1',tipo,fecha:d(0)}));
}
for(const tipo of ['fallo','bienvenida','calidad','compra','coach'])
  t(`${tipo}: solo cancelación sigue sin cerrar`, !API.casoCerrado({contract_id:'1',tipo,fecha:d(2)}));
API.set({});

// ── 1. El catálogo declara lo que creemos ─────────────────────────────
bloque('CATÁLOGO — quién cierra, quién espera, quién vuelve');
t('`pagado` y `ajuste_duplicada` cierran el caso',
  API.CIERRA.has('pagado') && API.CIERRA.has('ajuste_duplicada'));
t('`cobro_manual` y `actualizar_pago` esperan validación',
  API.ESPERA.has('cobro_manual') && API.ESPERA.has('actualizar_pago'));
t('un cobro a la espera NO cierra el caso (si no, se perdería sin validar)',
  !API.CIERRA.has('cobro_manual') && !API.CIERRA.has('actualizar_pago'));
t('los intentos NO cierran ni esperan — deben volver mañana',
  ['intento_1','intento_2'].every(k => !API.CIERRA.has(k) && !API.ESPERA.has(k) && API.TERMINAL.has(k)));
t('`cobro_no_confirmado` existe y devuelve a la lista',
  !!API.CATALOGO.cobro_no_confirmado && !API.CIERRA.has('cobro_no_confirmado') && !API.ESPERA.has('cobro_no_confirmado'));
t('`cobro_no_confirmado` no es botón de nadie: sólo lo pone el cron',
  !/'cobro_no_confirmado'/.test((SRC.match(/codigos=\[[^\]]*\]/g) || []).join(' ')));

// ── 2. Qué vuelve a la lista y qué no ─────────────────────────────────
bloque('POR LLAMAR — qué reaparece al día siguiente');
conGestiones([{ resultado: 'intento_1', created_at: d(1) + ' 09:00' }]);
t('intento de ayer → vuelve (es el diseño, no tocar)', porLlamar(CASO));
conGestiones([{ resultado: 'intento_1', created_at: d(0) + ' 09:00' }]);
t('intento de hoy → fuera del día', !porLlamar(CASO));
conGestiones([{ resultado: 'ajuste_duplicada', created_at: d(2) + ' 14:00' }]);
t('ajuste de duplicada → cerrado, no vuelve  [caso Elisa]', !porLlamar(CASO));
conGestiones([{ resultado: 'cobro_manual', created_at: d(2) + ' 10:00' }]);
t('cobro hecho → no vuelve…', !porLlamar(CASO));
t('…pero el caso sigue ABIERTO esperando validación', !API.casoCerrado(CASO) && API.enEspera(CASO));
conGestiones([{ resultado: 'pagado', created_at: d(2) + ' 10:00' }]);
t('validado «pagado» → cerrado', API.casoCerrado(CASO) && !porLlamar(CASO));
conGestiones([{ resultado: 'cobro_no_confirmado', created_at: d(1) + ' 10:00' }]);
t('el cron no lo confirmó → vuelve a la lista', porLlamar(CASO));

// ── 3. El ancla de episodio: lo viejo no tapa lo nuevo ────────────────
bloque('ANCLA DE EPISODIO — un desenlace viejo no puede tapar un impago nuevo');
const NUEVO = { contract_id: '1', first_seen: d(3), fecha: d(3) };
conGestiones([{ resultado: 'pagado', created_at: d(60) + ' 10:00' }], { '1': d(3) });
t('pagó hace 60 días y vuelve a fallar → se llama', porLlamar(NUEVO));
conGestiones([{ resultado: 'ajuste_duplicada', created_at: d(60) + ' 10:00' }], { '1': d(3) });
t('ajuste de hace 60 días → se llama', porLlamar(NUEVO));
conGestiones([{ resultado: 'cobro_manual', created_at: d(70) + ' 10:00' }], { '1': d(3) });
t('cobro de hace 70 días → se llama', porLlamar(NUEVO));

// ── 3b. Lo salvado no vuelve a la lista (decisión Cristina 27/10) ─────
bloque('RETENIDAS — una clienta salvada deja de aparecer como pendiente');
conGestiones([{ resultado: 'retenida', created_at: d(2) + ' 10:00' }]);
t('retenida hace 2 días → no vuelve  [caso Guadalupe]', !porLlamar(CASO));
conGestiones([{ resultado: 'pausa', created_at: d(2) + ' 10:00' }]);
t('pausada → no vuelve cada mañana (su recontacto entra por Agendadas)', !porLlamar(CASO));
conGestiones([{ resultado: 'cambio_producto', created_at: d(2) + ' 10:00' }]);
t('un cambio de producto también es retención', !porLlamar(CASO));
conGestiones([{ resultado: 'retenida', created_at: d(60) + ' 10:00' }], { '1': d(3) });
t('retenida hace 60 días y vuelve a entrar → se llama (ancla de episodio)', porLlamar(NUEVO));
conGestiones([{ resultado: 'retenida',  created_at: d(4) + ' 10:00' },
              { resultado: 'intento_1', created_at: d(1) + ' 09:00' }]);
t('tras la retención, un intento nuevo la devuelve al juego', porLlamar(CASO));
t('render() descarta de verdad las ya salvadas', /&& !yaSalvada\(c\)/.test(SRC));

// ── 4. Manda la gestión más reciente del episodio ─────────────────────
bloque('ORDEN — lo último que pasó es lo que vale');
conGestiones([{ resultado: 'cobro_manual', created_at: d(4) + ' 10:00' },
              { resultado: 'intento_1',    created_at: d(1) + ' 09:00' }]);
t('tras un cobro, un intento nuevo la devuelve al juego', porLlamar(CASO));
conGestiones([{ resultado: 'cobro_manual', created_at: d(4) + ' 10:00' },
              { resultado: 'cancelacion',  created_at: d(1) + ' 10:00' }]);
t('una cancelación posterior manda sobre el cobro', !API.enEspera(CASO));

// ── 5. Cómo se representa a la clienta en los listados ────────────────
bloque('LISTADOS — la tarjeta dice lo que de verdad pasó');
conGestiones([{ resultado: 'ajuste_duplicada', created_at: d(7) + ' 14:00', email: 'a@t.com' },
              { resultado: 'intento_1',        created_at: d(5) + ' 09:00', email: 'a@t.com' }], { '1': d(9) });
t('el cierre manda sobre el intento posterior  [caso Elisa]',
  API.gestionadasCards()[0].why.includes('Ajuste cuenta duplicada'));
conGestiones([{ resultado: 'pagado',    created_at: d(60) + ' 10:00', email: 'a@t.com' },
              { resultado: 'intento_1', created_at: d(1)  + ' 09:00', email: 'a@t.com' }], { '1': d(3) });
t('en un episodio NUEVO la tarjeta no puede decir «Pagado»',
  !API.gestionadasCards()[0].esPagado);
conGestiones([{ resultado: 'cobro_manual', created_at: d(2) + ' 10:00', email: 'a@t.com' }]);
t('un cobro sin validar sigue contando en «Pagos por validar»',
  API.gestionadasCards()[0].esCobroHecho);
conGestiones([{ resultado: 'actualizar_pago', created_at: d(2) + ' 10:00', email: 'a@t.com' }]);
t('«Actualizar el pago» sigue en espera pero NO se pinta como cobro hecho  [caso María Emilia 10/12]',
  API.gestionadasCards()[0].esCobroHecho && API.gestionadasCards()[0].esEsperaPago);
t('un «Cobro hecho» de verdad no lleva la marca de espera de pago',
  (conGestiones([{ resultado: 'cobro_manual', created_at: d(2) + ' 10:00', email: 'a@t.com' }]), !API.gestionadasCards()[0].esEsperaPago));
t('la tarjeta de espera de pago dice «Esperando nuevo método de pago» antes que «Cobro hecho»',
  /c\.esEsperaPago\?'<span[^>]*>Esperando nuevo método de pago[^<]*<\/span>':c\.esCobroHecho\?/.test(SRC));
conGestiones([{ tipo_caso: 'bienvenida', resultado: 'bienvenida_no_contesta', contacto: 'no_localizada', created_at: d(1) + ' 10:00', email: 'a@t.com' }]);
t('una bienvenida ya llamada sigue siendo bienvenida al re-registrar  [bug Carme 18/11]',
  API.gestionadasCards()[0].tipo === 'bienvenida' && API.gestionadasCards()[0].esBienvenida);
conGestiones([{ tipo_caso: 'derivada', resultado: 'retenida', created_at: d(1) + ' 10:00', email: 'a@t.com' }]);
t('una derivada ya gestionada sigue siendo derivada', API.gestionadasCards()[0].tipo === 'derivada');

// ── 6. Reparto de casos entre el equipo ──────────────────────────────
bloque('ASIGNACIÓN — se reparten fallos, bajas Y derivadas');
API.set({ ASIG: { '502': { agente: 'Martina' }, '503': { agente: 'Valentina' } } });
const conBotones = c => API.botonesAsignacion(c, 0);
// Carme, no Ana: `ayuda@` se renombró el 02/10 (ver bloque PSEUDÓNIMOS más abajo).
t('el equipo son las tres', API.EQUIPO.map(p => p.nombre).sort().join() === 'Carme,Martina,Valentina');
for (const tipo of ['fallo', 'baja', 'derivada'])
  t(`un caso de tipo «${tipo}» se puede repartir`, conBotones({ tipo, contract_id: '999' }).includes('Coger'));
t('una derivada de otra se puede pasar, no coger',
  !conBotones({ tipo: 'derivada', contract_id: '502' }).includes('Coger') &&
   conBotones({ tipo: 'derivada', contract_id: '502' }).includes('Pasar a'));
t('las tarjetas de sólo consulta del registro no se reparten',
  conBotones({ tipo: 'baja', contract_id: '999', registro: true }) === '');
t('sin contrato no hay con qué identificar el caso → sin botones',
  conBotones({ tipo: 'derivada', contract_id: '' }) === '');
t('«sin dueño» reconoce una derivada libre', API.sinDueno({ contract_id: '999' }));
t('«míos» reconoce la derivada de Valentina', API.esMio({ contract_id: '503' }));
t('…y no la de Martina', !API.esMio({ contract_id: '502' }));
API.set({});

// ── 7. La lista de cada una, y lo agendado que ya toca ───────────────
bloque('LA LISTA DE CADA UNA — cada persona entra a lo suyo');
t('al entrar, la lista arranca en «Mías»', API.verDePorDefecto() === '__mias__');
API.set({ ASIG: { a: { agente: 'Ana' }, m: { agente: 'Martina' } } });
const casos = [{ contract_id: 'a' }, { contract_id: 'm' }, { contract_id: 'x' }];
API.conVerDe('__mias__');
t('«Mías» (sesión de Valentina) no trae nada ajeno', API.filtrarPorDueno(casos).length === 0);
API.conVerDe('Ana');
t('se puede ver la lista de Ana', API.filtrarPorDueno(casos).map(c => c.contract_id).join() === 'a');
API.conVerDe('Martina');
t('…y la de Martina', API.filtrarPorDueno(casos).map(c => c.contract_id).join() === 'm');
API.conVerDe('__libre__');
t('…y el pozo sin dueño', API.filtrarPorDueno(casos).map(c => c.contract_id).join() === 'x');
API.conVerDe('');
t('«Todas» no filtra nada', API.filtrarPorDueno(casos).length === 3);
API.conVerDe('__mias__'); API.set({});

// 04/12/2026 (Valentina): reparto independiente y listas de asesorías/incidencias.
bloque('ASESORÍAS — asignación y filtro de dueño');
{
  const mine={tipo:'asesoria',asesoria_id:'123',contract_id:'9'};
  const libre={tipo:'asesoria',asesoria_id:'124',contract_id:'9'};
  const otra={tipo:'asesoria',asesoria_id:'125'};
  const ASIG={'ases:123':{agente:'Valentina'},'ases:125':{agente:'Martina'},'9':{agente:'Ana'}};
  API.set({ASIG});
  t('asesoría sin contrato recibe Coger y selector', API.botonesAsignacion({tipo:'asesoria',asesoria_id:'124'},0).includes('🙋 Coger') && API.botonesAsignacion({tipo:'asesoria',asesoria_id:'124'},0).includes('<select'));
  t('asigDe lee la asignación propia ases:123', API.asigDe(mine)===ASIG['ases:123']);
  t('asesoría sin dueño no hereda el del contrato', API.asigDe(libre)===null);
  for(const seccion of ['asesorias','incidencias']) {
    API.set({ASIG,seccion,verDe:'__mias__'});
    t(seccion+': Mías solo propias, sin las libres  [Valentina 10/12]', API.filtrarPorDueno([mine,libre,otra]).map(c=>c.asesoria_id).join() === '123');
    API.conVerDe('__libre__');
    t(seccion+': Sin dueño solo libres', API.filtrarPorDueno([mine,libre,otra])[0]===libre && API.filtrarPorDueno([mine,libre,otra]).length===1);
    API.conVerDe('Martina');
    t(seccion+': persona solo sus casos', API.filtrarPorDueno([mine,libre,otra]).length===1 && API.filtrarPorDueno([mine,libre,otra])[0]===otra);
    API.conVerDe('');
    t(seccion+': Todas incluye todo', API.filtrarPorDueno([mine,libre,otra]).length===3);
  }
  API.set({ASIG,seccion:'fallo',verDe:'__mias__'});
  t('fallo: Mías sigue incluyendo solo propias', API.filtrarPorDueno([mine,libre,otra]).length===1 && API.filtrarPorDueno([mine,libre,otra])[0]===mine);
  t('contador de asesorías: Mías solo propias también desde fallo', API.filtrarPorDueno([mine,libre,otra],'asesorias').length===1);
  API.set({});
}

bloque('AGENDADAS — una llamada con fecha no se pierde');
const hoy = new Date().toISOString().slice(0, 10);
const manana = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
const agendable = (prox, res = 'pausa') => { conGestiones([{ resultado: res, created_at: d(20) + ' 10:00', proxima_llamada: prox, email: 'a@t.com' }]); return API.gestionadasCards()[0]; };
t('una agendada para hoy es trabajo de hoy', agendable(hoy).prox.slice(0, 10) === hoy);
t('una vencida avisa de que venció, no dice «próx.»', agendable(d(2)).why.includes('venció'));
t('una futura sí dice «próx.»', agendable(manana).why.includes('próx.'));
t('el catálogo mantiene los seguimientos que generan fecha',
  !!API.CATALOGO.pausa && !!API.CATALOGO.segunda_llamada);
// La fuente de la verdad del cubo: sale de la gestión, no de la tarjeta viva
t('el cubo de agendadas se construye con `prox` <= hoy y sin duplicar lo vivo',
  /agendadas\s*=[\s\S]{0,400}?prox[\s\S]{0,200}?hoyISO\(\)[\s\S]{0,200}?yaEnVivas/.test(SRC));
t('«Derivadas» ya no cuenta las que están en «Agendadas»',
  /pausasFuturas\s*=\s*pausas\.filter\(c=>!yaAgendadas/.test(SRC));

// ── 7b. BUSCADOR — «no encuentra a la clienta» (reportado 29/09) ──────
// Dos fallos distintos, los dos reales:
//   1) el corpus se construía desde los cubos YA filtrados por dueña, así que desde que la
//      estación abre en «Mías» buscar a una clienta de otra compañera devolvía vacío;
//   2) el móvil se comparaba como texto crudo, y llega en formatos distintos según la fuente.
bloque('BUSCADOR — encontrar a la clienta, sea de quien sea');

const CLI = { nombre: 'Teresa Agulló Gil', email: 'tagullo@gmail.com', phone: '+34687233734' };
const SHOP = { nombre: 'Eva', email: 'eva@gmail.com', phone: '+34 655 67 29 08' };  // así lo da Shopify
const PELA = { nombre: 'Sandra', email: 's@gmail.com', phone: '667156008' };        // así lo da el formulario

t('encuentra por email', API.busca('tagullo@gmail.com', CLI));
t('encuentra por nombre, sin importar mayúsculas', API.busca('TERESA AGULLÓ', CLI));
t('encuentra el móvil tecleado sin prefijo aunque esté guardado con +34',
  API.busca('687233734', CLI));
t('encuentra el móvil de Shopify (con espacios) tecleando sólo los dígitos',
  API.busca('655672908', SHOP));
t('encuentra tecleando con +34 aunque esté guardado a pelo',
  API.busca('+34667156008', PELA));
t('encuentra tecleando el móvil con espacios, como lo dicta la clienta',
  API.busca('687 23 37 34', CLI));
t('no inventa coincidencias con un número corto (2 dígitos no son un teléfono)',
  !API.busca('67', { nombre: 'Otra', email: 'o@x.com', phone: '+34911223344' }));
t('sigue sin encontrar a quien no es', !API.busca('mercedes', CLI));

// La regresión de fondo: el corpus NO puede salir de los cubos filtrados por dueña/fecha.
const bloqueBusca = (SRC.match(/if\(busca\)\{[\s\S]{0,1600}?\n\s*\}\s*else if/) || [''])[0];
t('el corpus de búsqueda sale de LISTA + gestionadasCards() + REGISTRO, sin filtrar',
  /\.\.\.LISTA/.test(bloqueBusca) && /gestionadasCards\(\)/.test(bloqueBusca) && /\.\.\.REGISTRO/.test(bloqueBusca));
t('la búsqueda NO hereda «La lista de: …» ni el filtro de fecha',
  !/\bvivas\b|\bcontactadas\b|\bnolocal\b|\bporRegistrar\b|\bagendadas\b|\breg\b/.test(bloqueBusca));
t('filtrarPorDueno sigue gobernando la lista del día (no se ha desactivado)',
  /vivas\s*=\s*vd\(vivas\)/.test(SRC) && /const vd\s*=\s*l=>filtrarPorDueno/.test(SRC));

// ── 7c. CASOS CERRADOS — registrar la llamada sin ejecutar nada (29/09) ──
// Carme: «no em deixa CUPIDO seleccionar l'opció de tancament. Si he localizat o no, si he fet
// una trucada o dos». La tarjeta de sólo consulta no tenía botón «Registrar», así que 176
// mujeres que pidieron la baja y acabaron canceladas eran irregistrables: si alguien las
// llamaba, el trabajo existía y el dato no.
bloque('CASOS CERRADOS — que se pueda registrar la llamada');

const WORKER = fs.readFileSync(
  path.join(RAIZ, '..', 'flujo-bajas', 'worker', 'src', 'index.js'), 'utf8');
const SRC_WEB = fs.readFileSync(
  path.join(RAIZ, '..', 'flujo-bajas', 'web', 'index.html'), 'utf8');

t('la tarjeta de consulta CON contrato ya ofrece «Registrar»',
  /\$\{\(c\.registro && !nid\(c\.contract_id\)\)\?''/.test(SRC));
t('…y sin contrato sigue sin ofrecerlo (no hay dónde colgar la gestión)',
  /!nid\(c\.contract_id\)/.test(SRC));
t('un registro en un caso cerrado se puede deshacer',
  /const ultGestId = c\.gestId/.test(SRC) && !/const ultGestId = !c\.registro/.test(SRC));
t('el front avisa de que en un caso cerrado no se toca Appstle',
  /No cambia nada en Appstle/.test(SRC));
t('el front manda `solo_registro` al guardar',
  /solo_registro:soloRegistro/.test(SRC));
t('no se enseña el aviso de cancelación real cuando sólo se registra',
  /CANCELA_APPSTLE\.has\(resultado\) && !soloRegistro/.test(SRC));
t('ni el de pausa real', /resultado==='pausa' && !editId && !soloRegistro/.test(SRC));

t('el worker NO cancela en Appstle si viene `solo_registro`',
  /RESULTADOS_CANCELAN\.has\(resultado\) && !b\.es_test && !soloRegistro/.test(WORKER));
t('el worker NO mueve el cobro si viene `solo_registro`',
  /resultado === "pausa" && !b\.es_test && contractId && prox && !soloRegistro/.test(WORKER));
t('…pero la gestión se guarda igual (el INSERT no depende del flag)',
  /const soloRegistro = !!b\.solo_registro/.test(WORKER)
  && WORKER.indexOf('const soloRegistro') < WORKER.indexOf('INSERT INTO gestiones'));
t('el email de 72h sigue atado SÓLO a fallo_pago + intento_2',
  /tipo === "fallo_pago" && resultado === "intento_2"/.test(WORKER));

// ── 7d. SOLICITUDES — dedupear antes de cortar, y no callar el tope ───
bloque('SOLICITUDES — el tope cuenta mujeres, no pulsaciones');
t('ya no se corta a 60 filas antes de dedupear',
  !/accion_final === "solicitud_baja"\)[\s\S]{0,200}?\.slice\(0, 60\)/.test(WORKER));
t('se agrupa por clienta ANTES de aplicar el tope',
  WORKER.indexOf('porClienta.set') < WORKER.indexOf('todas.slice(0, MAX_SOLICITUDES)'));
t('el tope es de clientas y sube a 200', /MAX_SOLICITUDES = 200/.test(WORKER));
t('se queda con la solicitud MÁS RECIENTE de cada clienta',
  /String\(x\.created_at \|\| ""\) > String\(prev\.created_at \|\| ""\)/.test(WORKER));
t('lo que el tope descarta se publica, no se calla',
  /solicitudes\.descartadas = solicitudes_descartadas/.test(WORKER)
  && /solicitudes\.total_clientas = todas\.length/.test(WORKER));

// ── 7e. «reactivada después» tiene que significar después ─────────────
bloque('REACTIVADA — «después» significa después');
t('se guarda la FECHA de la reactivación, no sólo que exista',
  /MAX\(COALESCE\(occurred_at, received_at\)\)/.test(WORKER) && /reactivadosMap/.test(WORKER));
t('el flag compara con la fecha de la solicitud',
  /reactivada: reactivadaDespues\(r\.customer_id, r\.created_at\)/.test(WORKER));
t('sin fecha de reactivación, no se marca',
  /if \(!ult\) return false/.test(WORKER));
t('ya no queda el Set antiguo sin fechas', !/reactivadosSet/.test(WORKER));

// ── 7f. PSEUDÓNIMOS — dos planos que no hay que «unificar» (02/10) ────
// DOMMA usa pseudónimos: `ayuda@` es **Carme** dentro del equipo y **Marta** (la coach) de
// cara a la clienta. Es la misma persona. La etiqueta «Ana» se retiró. Que la estación diga
// Carme y los correos digan Marta NO es una incoherencia: es nombre interno vs nombre real.
// Este bloque existe para que quien vea los dos nombres no los «arregle».
bloque('PSEUDÓNIMOS — Carme dentro, Marta de cara a la clienta');

t('el equipo de la estación es Carme · Valentina · Martina',
  /nombre:'Carme',\s*email:'ayuda@wearedomma\.com'/.test(SRC)
  && /nombre:'Valentina'/.test(SRC) && /nombre:'Martina'/.test(SRC));
t('«Ana» ya no figura como miembro del equipo',
  !/nombre:'Ana'/.test(SRC));
t('las derivadas de coaching se rotulan a Carme, no a Ana',
  /Derivada a Carme/.test(SRC) && !/Derivada a Ana/.test(SRC));
t('los correos a la clienta nombran a Marta, que es la coach real',
  (WORKER.match(/botonAgenda\("Agendar una sesión con Marta"\)/g) || []).length === 4
  && !/sesión con Ana/.test(WORKER));
t('…y el enlace de agenda sigue siendo el calendario compartido «Coach Domma»',
  /AGENDA_COACH = "https:\/\/calendar\.app\.google\/ZVoMELJseJ8TBZMg7"/.test(WORKER));
t('el worker normaliza los alias retirados al ESCRIBIR (sesiones cacheadas)',
  /const ALIAS_AGENTE = \{ Ana: "Carme"/.test(WORKER)
  && /normAgente\(b\.agente\)\.slice\(0, 60\)/.test(WORKER)
  && /const agente = normAgente\(b\.agente\)/.test(WORKER));
t('…porque el JWT se cachea y una sesión abierta sigue firmando con el nombre viejo',
  /se cachea en el navegador/.test(WORKER));
t('queda escrito POR QUÉ los dos nombres conviven (si no, alguien los unifica)',
  /PSEUDÓNIMOS/.test(WORKER) && /PSEUDÓNIMOS/.test(SRC));

// ── 7g. LA BAJA SE COMPLETA EN EL FORMULARIO (22/10, tarde) ──────────
// El formulario ES la vía de baja: la clienta la termina ahí y el motivo queda registrado,
// que es lo que hacía falta para medir. A la estación solo llega lo que el gate S19 frena y
// los fallos de pago.
//
// Esto se tocó DOS veces el 22/10: por la mañana se mandaron todas las médicas a Carme sin
// cancelar, y por la tarde se revirtió. Razón de la vuelta atrás: obligar a esperar una
// llamada dejaba a la clienta sin salida — 9 escribieron «no puedo darme de baja» en un mes,
// una de ellas lo intentó 10 veces en una hora cambiando de motivo. Y el muro no retiene:
// 7 de esas 9 acabaron canceladas igual, solo que enfadadas y por WhatsApp.
bloque('BAJA — se completa en el formulario, no en una llamada');

t('«Continuar con mi baja» EJECUTA la baja, no abre una solicitud',
  /onclick="action\('baja'\)">Continuar con mi baja/.test(SRC_WEB)
  && !/onclick="solicitarBaja\(\)"/.test(SRC_WEB));
t('ya no queda la función que la convertía en solicitud de 72h',
  !/function solicitarBaja\(/.test(SRC_WEB));
t('la pantalla médica vuelve a ofrecer la baja inmediata',
  /onclick="action\('baja'\)">Darme de baja ahora/.test(SRC_WEB));
t('…y mantiene la alternativa de llamada, sin obligar a ella',
  /Prefiero que me llaméis/.test(SRC_WEB));
t('el aviso de la ventana de 5 días sigue en la pantalla médica',
  /\$\{avisoRenovacion\(\)\}[\s\S]{0,200}Darme de baja ahora/.test(SRC_WEB));
t('una baja médica se cancela sola con 2 pedidos (no exige los 2 meses)',
  /esBajaMedica\s*\n?\s*\?\s*\(esTestCust \|\| t\.pedidos >= Number\(env\.MIN_PEDIDOS\)\)/.test(WORKER));
t('el gate S19 sigue en pie para el resto de motivos',
  /: cumpleMinimo\(env, c, t, customerId\)/.test(WORKER));
t('el motivo se sigue registrando al cancelar (es para lo que se mide)',
  /motivo:STATE\.motivo/.test(SRC_WEB));

// ── 7h. EL RELOJ DE LAS MÉDICAS (22/10) ──────────────────────────────
// Desde que las médicas no se auto-cancelan, la clienta sigue ACTIVA hasta que la llamen y
// le hemos prometido por escrito «menos de 72h». Si se pasa, se le cobra y se le envía otra
// vez un producto que dice que le sienta mal — y ya no tiene botón para pararlo. El aviso a
// las 48h deja 24h de margen. Sin esto, el plazo depende de que alguien se acuerde.
bloque('MÉDICAS — el reloj de las 72h');

t('se avisa a las 48h y el límite es 72h',
  /MEDICO_AVISO_H = 48, MEDICO_LIMITE_H = 72/.test(SRC));
t('se reconoce como médica por motivo o por el comentario del worker',
  /\['salud','incompatible'\]\.includes\(s\.motivo\)/.test(SRC)
  && /\(s\.comentario\|\|''\)==='motivo_medico'/.test(SRC));
t('el reloj cuenta en HORAS, no en días (72h no es «3 días»)',
  /Math\.floor\(\(Date\.now\(\)-d\.getTime\(\)\)\/3600000\)/.test(SRC));
t('la fecha se interpreta como UTC, no como hora local',
  /replace\(' ','T'\)\+\(String\(f\)\.length<=16\?':00Z':'Z'\)/.test(SRC));
t('la tarjeta se pone ROJA al pasar de 72h y ámbar al pasar de 48h',
  /c\.medico&&c\.horas>=MEDICO_LIMITE_H\)\?'red':\(c\.medico&&c\.horas>=MEDICO_AVISO_H\)\?'amber'/.test(SRC));
t('el reloj se pinta en el texto de la tarjeta',
  /\$\{esc\(relojMedico\(c\)\)\}/.test(SRC));
t('las médicas tienen cubo y chip propios (en Derivadas se pierden entre ~100)',
  /\['medicas','🩺 Médicas'\]/.test(SRC) && /filtro==='medicas'\)\{ VIS=medicas; \}/.test(SRC));
t('las más viejas salen primero',
  /medicas\s*=\s*vd\(vivas\.filter\(x=>x\.medico\)\)\.sort\(\(a,b\)=>\(b\.horas\|\|0\)-\(a\.horas\|\|0\)\)/.test(SRC));
t('la barra del día canta las vencidas',
  /medVencidas[\s\S]{0,160}pasa\$\{medVencidas===1\?'':'n'\} de 72 h/.test(SRC));


// ── 👋 Bienvenidas: llamada de onboarding a las altas (16/11/2026) ────
bloque('BIENVENIDAS — quién sale del cubo y qué NO puede romper');
{
  const B = { tipo: 'bienvenida', bienvenida: true, contract_id: '1', alta: d(8), fecha: d(4) };
  const NC = { tipo_caso: 'bienvenida', resultado: 'bienvenida_no_contesta', contacto: 'no_localizada' };
  conGestiones([]);
  t('sin gestiones → hay que llamarla', !API.bienvenidaCerrada(B));
  conGestiones([{ tipo_caso: 'bienvenida', resultado: 'bienvenida_bien', created_at: d(1) + ' 10:00' }]);
  t('se habló con ella → sale', API.bienvenidaCerrada(B));
  conGestiones([{ ...NC, created_at: d(3) + ' 10:00', proxima_llamada: d(0) }]);
  t('no contestó y la 2ª llamada es HOY → vuelve', !API.bienvenidaCerrada(B));
  conGestiones([{ ...NC, created_at: d(3) + ' 10:00', proxima_llamada: d(1) }]);
  t('2ª llamada vencida (era ayer) → sigue saliendo, no se pierde', !API.bienvenidaCerrada(B));
  conGestiones([{ ...NC, created_at: d(0) + ' 10:00', proxima_llamada: d(-2) }]);
  t('2ª llamada para pasado mañana → no sale todavía', API.bienvenidaCerrada(B));
  conGestiones([{ ...NC, created_at: d(0) + ' 10:00' }]);
  t('no contestó hoy y sin fecha → fuera del día', API.bienvenidaCerrada(B));
  conGestiones([{ ...NC, created_at: d(2) + ' 10:00' }, { ...NC, created_at: d(1) + ' 10:00' }]);
  t('dos sin respuesta → no se insiste más', API.bienvenidaCerrada(B));
  conGestiones([{ tipo_caso: 'baja', resultado: 'retenida', created_at: d(40) + ' 10:00' }]);
  t('una llamada ANTERIOR al alta (otra suscripción) no la esconde', !API.bienvenidaCerrada(B));
  conGestiones([{ tipo_caso: 'bienvenida', resultado: 'cancelacion', created_at: d(1) + ' 10:00' }]);
  t('si canceló en la llamada → sale', API.bienvenidaCerrada(B));

  t('la 2ª llamada se propone en día laborable: viernes → lunes',
    API.diaSiguienteHabil('2026-11-20') === '2026-11-23' && API.diaSiguienteHabil('2026-11-16') === '2026-11-17');

  const COD = ['bienvenida_bien', 'bienvenida_dudas', 'bienvenida_no_sabia', 'bienvenida_salvada', 'bienvenida_no_contesta'];
  t('los códigos de bienvenida existen y son del día (`term`)',
    COD.every(k => API.CATALOGO[k] && API.TERMINAL.has(k)));
  t('NO cierran ni esperan: un cierre taparía una baja futura de la misma clienta',
    COD.every(k => !API.CIERRA.has(k) && !API.ESPERA.has(k)));
  t('caben en la columna `resultado` (el worker corta a 40)', COD.every(k => k.length <= 40));
  t('la bienvenida no ofrece `intento_2` (dispararía el protocolo de 72 h) ni `retenida`',
    (() => { const i = SRC.indexOf("if(caso.tipo==='bienvenida'){"), j = SRC.indexOf("} else if(contacto==='no_localizada'){", i);
             const b = SRC.slice(i, j); return i > 0 && j > i && !/'intento_[12]'|'retenida'/.test(b) && /'bienvenida_no_contesta'/.test(b) && /'cancelacion'/.test(b); })());
  t('se registra con su propio tipo de caso',
    /caso\.tipo==='bienvenida'\?'bienvenida':\(caso\.tipo==='calidad'\?'calidad':\(caso\.tipo==='compra'\?'compra_unica':'baja'\)\)/.test(SRC));
  t('la sección se carga con `.catch`: si falla, la estación sigue en pie',
    /\/api\/dashboard\/bienvenidas'[^\n]*\.catch\(\(\)=>\(\{\}\)\)/.test(SRC));
  t('las bienvenidas no entran en LISTA (no hinchan «Todas» ni la barra del día)',
    (() => { const a = SRC.indexOf('LISTA=[\n'), b = SRC.indexOf('\n  ];', a);
             return a > 0 && b > a && !/bienvenida|BIENV/i.test(SRC.slice(a, b)); })()
    && /const bienv = dfil\(BIENV\)/.test(SRC) && !/todas:[^\n]*bienv\.length[^\n]*medicas:/.test(SRC));
  t('sin botones de reparto: es una lista compartida',
    API.botonesAsignacion({ bienvenida: true, contract_id: '1' }, 0) === '');
  // ── ⭐ Perfil rescatable (19/11/2026) ──
  t('rescate: clienta nueva primero', API.nivelRescate({ motivo: 'precio', antiguedad: '<1m' }) === 0);
  t('rescate: muro (menos de 2 pedidos) = nueva', API.nivelRescate({ motivo: 'gate_2pedidos' }) === 0);
  t('rescate: 2 productos primero aunque sea antigua', API.nivelRescate({ motivo: 'acumulo', antiguedad: '>6m', pedidos: 9, n_productos: 2 }) === 0);
  t('rescate: antigua con 1 producto = normal', API.nivelRescate({ motivo: 'puntual', antiguedad: '5-6m', pedidos: 6, n_productos: 1 }) === 1);
  t('rescate: salud, ya mejor o no noto nada → al final, aunque sea nueva',
    ['salud', 'incompatible', 'resuelto', 'resultados'].every(m => API.nivelRescate({ motivo: m, antiguedad: '<1m', n_productos: 3 }) === 2));
  t('rescate: la marca dice por qué', API.marcaRescate({ motivo: 'precio', antiguedad: '1-2m', n_productos: 2 }).includes('nueva, 2 productos') && API.marcaRescate({ motivo: 'salud' }) === '');
  t('rescate: el orden no toca las médicas ni la búsqueda', /if\(!busca && \(filtro==='baja'\|\|filtro==='derivada'\)\) VIS = \[0,1,2,undefined\]/.test(SRC));
  // ── 🔎 Calidad (19/11/2026) ──
  {
    const Q = { tipo: 'calidad', calidad: true, contract_id: '1', fecha: d(2) };
    conGestiones([]);
    t('calidad: sin llamar → sale en la lista', !API.calidadCerrada(Q));
    conGestiones([{ tipo_caso: 'calidad', resultado: 'calidad_envio', created_at: d(1) + ' 10:00', contract_id: '1' }]);
    t('calidad: hablaron → sale del cubo', API.calidadCerrada(Q));
    conGestiones([{ tipo_caso: 'calidad', resultado: 'calidad_no_contesta', created_at: d(1) + ' 10:00', contract_id: '1', proxima_llamada: d(0) }]);
    t('calidad: no contestó y la 2ª es hoy → vuelve', !API.calidadCerrada(Q));
    conGestiones([1, 2].map(k => ({ tipo_caso: 'calidad', resultado: 'calidad_no_contesta', created_at: d(k) + ' 10:00', contract_id: '1' })));
    t('calidad: dos sin respuesta → no se insiste', API.calidadCerrada(Q));
    conGestiones([{ tipo_caso: 'baja', resultado: 'retenida', created_at: d(1) + ' 10:00', contract_id: '1' }]);
    t('calidad: una gestión de OTRO tipo no la cierra', !API.calidadCerrada(Q));
    // 27/11/2026 (Carme): revisado sin llamar → cierra, sin 2ª llamada.
    conGestiones([{ tipo_caso: 'calidad', resultado: 'calidad_revisado', created_at: d(1) + ' 10:00', contract_id: '1' }]);
    t('calidad: «Revisado · no es fallo nuestro» la cierra', API.calidadCerrada(Q));
    t('calidad: «Revisado» se ofrece también sin localizarla', /contacto==='no_localizada' \? \['calidad_no_contesta','calidad_revisado'\]/.test(SRC));
    const CQ = Object.keys(API.CATALOGO).filter(k => k.startsWith('calidad_'));
    t('calidad: 8 códigos, ninguno cancela, cierra ni espera', CQ.length === 8 && CQ.every(k => !API.CATALOGO[k].cancela && !API.CIERRA.has(k) && !API.ESPERA.has(k) && API.TERMINAL.has(k) && k.length <= 40));
    t('calidad: el registro no ofrece Cancelación ni Pausa (ya está de baja)',
      (() => { const i = SRC.indexOf("} else if(caso.tipo==='calidad'){"), j = SRC.indexOf("} else if(contacto==='no_localizada'){", i);
               const b = SRC.slice(i, j); return i > 0 && j > i && !/'cancelacion'|'pausa'|'compra_unica/.test(b) && /'calidad_no_contesta'/.test(b); })());
    t('calidad: la nota es obligatoria si hablaron', /caso\.tipo==='calidad' && contacto==='localizada' && resultado!=='calidad_no_quiere' && nota\.length<5/.test(SRC));
    conGestiones([{ tipo_caso: 'calidad', resultado: 'calidad_no_contesta', created_at: d(1) + ' 10:00', email: 'a@t.com', contract_id: '1' }]);
    t('calidad: ya llamada sigue siendo de calidad al re-registrar', API.gestionadasCards()[0].tipo === 'calidad');
    t('calidad: sin botones de reparto', API.botonesAsignacion({ calidad: true, contract_id: '1' }, 0) === '');
    t('calidad: se carga con `.catch`', /\/api\/dashboard\/calidad'[^\n]*\.catch\(\(\)=>\(\{\}\)\)/.test(SRC));
  }
  conGestiones([{ ...NC, created_at: d(1) + ' 10:00', proxima_llamada: d(0) }]);
  t('su 2ª llamada NO se cuela en «Agendadas» (va por dueña): la tarjeta va marcada',
    API.gestionadasCards().every(c => c.esBienvenida) && /c\.prox && !c\.esBienvenida/.test(SRC));

  const W = fs.readFileSync(path.join(RAIZ, '..', 'flujo-bajas', 'worker', 'src', 'index.js'), 'utf8');
  t('worker: `bienvenida` es un tipo de caso propio (ni baja ni fallo de pago)',
    /b\.tipo_caso === "bienvenida" \? "bienvenida" : \(b\.tipo_caso === "calidad" \? "calidad" : \(b\.tipo_caso === "compra_unica" \? "compra_unica" : "baja"\)\)/.test(W));
  t('worker: el email de 72 h sigue atado SOLO a fallo_pago',
    /tipo === "fallo_pago" && resultado === "intento_2"/.test(W));
  t('worker: la entrega sale de `deliveredAt`, no de «enviado»',
    /f\.deliveredAt/.test(W) && !/entregado_at[^\n]*displayStatus === "FULFILLED"/.test(W));
  t('worker: la ruta exige credenciales y el refresco a mano es solo de admin',
    /pathname === "\/api\/dashboard\/bienvenidas"[\s\S]{0,300}?verView\(me\)[\s\S]{0,300}?me\.role !== "admin"\) delete b\.refrescar/.test(W));
  t('worker: el grupo sin llamar NO llega a la lista de Carme',
    /r\.grupo !== "control"/.test(W));
  t('worker y front usan las mismas etiquetas',
    ['bienvenida_bien', 'bienvenida_dudas', 'bienvenida_no_sabia', 'bienvenida_salvada'].every(k => W.includes('"' + k + '"')));
  // Funciones puras del worker, ejecutadas de verdad.
  const trozo = (desde, hasta) => W.slice(W.indexOf(desde), W.indexOf(hasta));
  const pedidoDelAlta = new Function(trozo('function pedidoDelAlta', 'async function refrescarBienvenidas') + '; return pedidoDelAlta;')();
  const alta = '2026-11-10T10:00:00Z';
  t('casa el pedido creado con el alta',
    pedidoDelAlta([{ name: '#2', createdAt: '2026-11-10T10:00:05Z' }, { name: '#1', createdAt: '2026-09-01T10:00:00Z' }], alta).name === '#2');
  t('un pedido de hace meses NO vale como «el del alta»',
    pedidoDelAlta([{ name: '#1', createdAt: '2026-09-01T10:00:00Z' }], alta) === null);
  t('un pedido cancelado no cuenta',
    pedidoDelAlta([{ name: '#2', createdAt: '2026-11-10T10:00:05Z', cancelledAt: '2026-11-10T12:00:00Z' }], alta) === null);
  const grupo = new Function(trozo('const BIENVENIDA_CONTROL_DE_CADA', '/** Desde qué día de ENTREGA') + '; return grupoBienvenida;')();
  const ids = Array.from({ length: 4000 }, (_, i) => String(23000000000000 + i * 7919));
  const nCtl = ids.filter(x => grupo(x) === 'control').length;
  t(`el grupo sin llamar es ~1 de cada 4 (${nCtl} de 4000)`, nCtl > 880 && nCtl < 1120);
  t('y es estable: la misma clienta cae siempre en el mismo grupo', ids.slice(0, 50).every(x => grupo(x) === grupo(x)));
}

// ── Navegación en dos pestañas (16/11/2026) ───────────────────────────
bloque('PESTAÑAS — nuevas clientas y fallos de pago; las bajas no se pierden');
{
  const S = (SRC.match(/const SECCIONES=\{[\s\S]*?\n\};/) || [''])[0];
  t('hay cuatro secciones: bienvenida, fallo, compra y otros', /bienvenida:\{/.test(S) && /fallo:\{/.test(S) && /otros:\{/.test(S) && /compra:\{/.test(S));
  t('las cancelaciones NO están en las dos pestañas de trabajo',
    (() => { const f = (S.match(/fallo:\{[^\n]*/) || [''])[0], w = (S.match(/bienvenida:\{[^\n]*/) || [''])[0];
             return !/'baja'|'derivada'|'cancelada'|'senal'|'medicas'/.test(f + w); })());
  t('…pero siguen a un clic: médicas, derivadas, bajas y alertas viven en «Quieren irse»; canceladas, en el historial',
    (() => { const o = (S.match(/otros:\{[^\n]*/) || [''])[0];
             return o.includes("'irse'") && o.includes("'calidad'") && o.includes("'agendadas'")
               && /const irse = \[\.\.\.vivas\.filter\(x=>x\.tipo==='baja'\|\|x\.tipo==='derivada'\), \.\.\.senales\]/.test(SRC)
               && /const HISTORIAL=\[[^\n]*'cancelada'[^\n]*'pausasfut'|const HISTORIAL=\[[^\n]*'pausasfut'[^\n]*'cancelada'/.test(SRC); })());
  t('la prioridad se ve en la tarjeta (etiqueta grande), no solo en el texto pequeño',
    /<div class="ctr">\$\{prioridad\(c\)\}/.test(SRC) && /function prioridad\(c\)\{[\s\S]{0,400}c\.medico\) return p\('red'/.test(SRC));
  t('en «Quieren irse» las médicas van SIEMPRE primero (plazo de 72 h)',
    /const med = VIS\.filter\(c=>c\.medico\)[^\n]*\n\s*VIS = \[\.\.\.med, \.\.\.VIS\.filter/.test(SRC));
  t('«Bajas por cerrar» sólo se pinta si queda algún caso vivo',
    /filter\(k=>k!=='otros'\|\|nSec\.otros\|\|seccion==='otros'\)/.test(SRC));
  t('las médicas cuentan para que la pestaña no desaparezca con una dentro',
    /otros: medicas\.length \+/.test(SRC));
  t('Carme entra a bienvenidas y el resto a fallos de pago',
    /me\.email==='ayuda@wearedomma\.com' \? 'bienvenida' : 'fallo'/.test(SRC));
  t('la barra del día es la de la pestaña, no la de toda la estación',
    /const pendientes = seccion==='incidencias' \? nSec\.incidencias : seccion==='asesorias' \? nSec\.asesorias : seccion==='coach' \? nSec\.coach : seccion==='compra' \? compras\.length : seccion==='bienvenida' \? bienv\.length : vivasSec\.length\+agS\.length\+porRegSec\.length/.test(SRC));
  t('el buscador sigue mirando TODO (no hereda la pestaña)',
    /const vivasB=\[\.\.\.LISTA, \.\.\.BIENV\.filter\(c=>!bienvenidaCerrada\(c\)\), \.\.\.CALID, \.\.\.TEMPRANAS, \.\.\.COMPRA, \.\.\.COACH\.filter\(c=>!coachCerrada\(c\)\), \.\.\.ASES\.filter\(asesoriaPendiente\)\]/.test(SRC)
    && /for\(const c of \[\.\.\.vivasB, \.\.\.gestionadasCards\(\), \.\.\.REGISTRO\]\)/.test(SRC));
  // 24/11/2026 · caso Olga: buscando a una clienta nueva salía solo su historial de fallo.
  t('el buscador incluye bienvenidas y calidad', /\.\.\.BIENV\.filter/.test(SRC) && /\.\.\.CALID, \.\.\.TEMPRANAS, \.\.\.COMPRA, \.\.\.COACH\.filter\(c=>!coachCerrada\(c\)\), \.\.\.ASES\.filter\(asesoriaPendiente\)\]/.test(SRC));
  t('si la clienta tiene tarjeta viva, su historial no sale en la búsqueda', /if\(c\.gestionada && quien\(c\)\.some\(x=>conViva\.has\(x\)\)\) continue;/.test(SRC));
}

// 24/11/2026 · Decisión de Cristina tras el feedback de Carme: tres cambios, fuente real.
bloque('LUNA, CALIDAD Y COMPRA ÚNICA');
{
  t('LUNA: todas las alertas van tras médicas y antes de ⭐',
    ['no_puede_darse_de_baja','efectos_secundarios','no_le_funciona','otra'].every(m=>API.nivelIrse({tipo:'senal',motivo:m})===1)
    && API.nivelIrse({medico:true,tipo:'senal'})===0 && API.nivelIrse({rescate:0})===2
    && API.nivelIrse({rescate:1})===3 && API.nivelIrse({rescate:2})===4);
  const alertas=[{motivo:'otra',fecha:'2026-11-15'}, {motivo:'otra',ultima_senal:'2026-11-10'},
    {motivo:'efectos_secundarios',fecha:'2026-11-20'}, {motivo:'no_puede_darse_de_baja',fecha:'2026-11-21'}];
  t('LUNA: bloqueo y efectos primero, el resto de más antigua a más nueva',
    alertas.sort(API.compararSenales).map(c=>c.ultima_senal||c.fecha).join() === '2026-11-20,2026-11-21,2026-11-10,2026-11-15');
  t('LUNA: chip rojo con guion claro', API.prioridad({tipo:'senal',motivo:'otra'}).includes('🔴 Alerta de LUNA · llamar hoy')
    && API.prioridad({tipo:'senal'}).includes('La clienta le dijo a LUNA que se quiere ir. Es la llamada que más se rescata'));
  t('LUNA: conserva el chip de no poder darse de baja', API.prioridad({tipo:'senal',motivo:'no_puede_darse_de_baja'}).includes('🔴 Urgente · no puede darse de baja'));
  t('calidad: chip y subtítulo dicen fallo nuestro', SRC.includes('🔎 Fallo nuestro (calidad)') && SRC.includes('Bajas y calidad por fallo nuestro'));
  t('compra: sección entre fallos y bajas, con sus dos listas', SRC.includes("['bienvenida','fallo','compra','otros','asesorias','incidencias','coach']")
    && SRC.includes("compra:{def:'compra', chips:[['compra','Por llamar'],['compra_hechas','Ya llamadas']]}")
    && SRC.includes("compra:['🛒 Compra única','Pasar a suscripción']"));
  const codes=['compra_unica_suscrita','compra_unica_interesada','compra_unica_no_quiere'];
  t('compra: tres resultados finales y sin acciones sobre la suscripción', codes.every(k=>API.TERMINAL.has(k)&&!API.CIERRA.has(k)&&!API.ESPERA.has(k)&&!API.CATALOGO[k].cancela));
  t('compra: no contesta no es terminal', API.CATALOGO.compra_unica_no_contesta.tone==='amber'&&!API.TERMINAL.has('compra_unica_no_contesta'));
  t('compra: suscrita celebra y las etiquetas son claras', API.CATALOGO.compra_unica_suscrita.win==='🛒 Suscrita'
    && API.CATALOGO.compra_unica_interesada.b==='Le interesa: enviar enlace' && API.CATALOGO.compra_unica_no_quiere.tone==='gray');
  t('compra: el endpoint tiene catch para no romper la estación', /compra-unica'[^\n]*\.catch\(\(\)=>\(\{\}\)\)/.test(SRC));
  t('compra: solo sus resultados, sin cancelación ni pausa', (()=>{
    const bloque=SRC.slice(SRC.indexOf("if(caso.tipo==='compra'){"),SRC.indexOf("} else if(caso.tipo==='bienvenida'){"));
    return [...codes,'compra_unica_no_contesta'].every(k=>bloque.includes(k))&&!/cancelacion|pausa|intento_2/.test(bloque);
  })());
  t('compra: guardar envía compra_unica', SRC.includes("caso.tipo==='compra'?'compra_unica':'baja'"));
  t('compra: nota obligatoria si hablaron', SRC.includes("caso.tipo==='compra' && contacto==='localizada' && nota.length<5"));
  conGestiones([{tipo_caso:'compra_unica',customer_id:'9',contract_id:'',resultado:'compra_unica_interesada',created_at:d(1)}]);
  t('compra: el historial conserva tipo y marca', API.gestionadasCards()[0].tipo==='compra'&&API.gestionadasCards()[0].esCompra);
  t('compra: sin asignación ni prioridad incluso desde historial', API.botonesAsignacion({tipo:'compra',contract_id:'1'},0)===''
    && API.prioridad({tipo:'compra'})==='' && API.prioridad({esCompra:true})==='');
  t('compra: hablaron → fuera', API.compraCerrada({customer_id:'9'}));
  conGestiones([{tipo_caso:'compra_unica',customer_id:'9',contract_id:'',resultado:'compra_unica_no_contesta',created_at:d(1)}]);
  t('compra: un intento de ayer vuelve', !API.compraCerrada({customer_id:'9'}));
  conGestiones([1,2].map(k=>({tipo_caso:'compra_unica',customer_id:'9',contract_id:'',resultado:'compra_unica_no_contesta',created_at:d(k)})));
  t('compra: dos intentos salen de la lista', API.compraCerrada({customer_id:'9'}));
  t('compra: ficha cuenta producto, entrega, primera compra y guion', (()=>{
    const ficha=API.fichaCompra({productos:['Deseo <x>'],entregado:'2026-11-10',primera_compra:true});
    return ficha.includes('Deseo &lt;x&gt;')&&ficha.includes('Primera compra')&&ficha.includes('Llamada de seguimiento: pregúntale')&&ficha.includes('No insistas si no le interesa.');
  })());
}

// ── 8. Humo contra producción (opcional) ──────────────────────────────
if (PROD) {
  bloque('PRODUCCIÓN — endpoints y páginas vivas');
  const API_BAJAS = 'https://manage.wearedomma.com';
  // 90s, no 30: /today recorre los ~650 intentos de cobro de Appstle y tarda entre 14s y 47s
  // medidos el 29/09. Con 30s el humo cantaba «/today no responde» estando perfectamente vivo,
  // y un test que da falsas alarmas acaba ignorándose entero.
  const pedir = async (u, o) => { try { return await fetch(u, { signal: AbortSignal.timeout(90000), ...o }); }
                                  catch { return { ok: false, status: 0 }; } };
  for (const [nombre, ruta] of [['asignar', '/api/dashboard/asignar'], ['fallos-sync', '/api/dashboard/fallos-sync'],
                                ['gestion', '/api/dashboard/gestion']]) {
    const r = await pedir(API_BAJAS + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    t(`${nombre} exige credenciales (401)`, r.status === 401);
  }
  const qa = await pedir(API_BAJAS + '/api/dashboard/qa-autovalidar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  t('la ruta QA temporal sigue borrada (404)', qa.status === 404);

  const hoy = await pedir('https://gestorsubs-domma.cristina-ed1.workers.dev/today');
  let vivos = null;
  if (hoy.ok) { const j = await hoy.json(); vivos = (j.failed || []).length + (j.dunning_skipped || []).length;
    t(`/today responde y trae fallos vivos (${vivos})`, vivos > 0);
    t('/today trae contract_status (lo necesita «Ha pagado»)',
      [...(j.failed || []), ...(j.dunning_skipped || [])].every(f => 'contract_status' in f));
  } else t('/today responde', false);

  const pag = await pedir('https://data.wearedomma.com/llamadas/?_qa=' + Date.now());
  const html = pag.ok ? await pag.text() : '';
  t('la estación en vivo sirve el código de este repo',
    html.includes('casoCerrado') && html.includes('enEspera') && html.includes('cobro_no_confirmado'));
  t('ya no queda el desplegable «Soy:» (la identidad sale del login)',
    !html.includes('domma_agente'));
}

// 24/11/2026 — Render real de tarjetas LUNA; solo se aíslan los adornos ajenos al caso.
{
  const tarjeta = new Function('prioridad', `
    ${linea('const esc=')}
    const histDe=()=>[], avisoContrato=()=>'', relojMedico=()=>'', diasEspera=()=>0;
    const puntosContactos=()=>'', insigniaDueno=()=>'', histInner=()=>'', botonesAsignacion=()=>'';
    ${extraer('function tarjeta(')}
    return tarjeta;
  `)(API.prioridad);
  const potencial = {tipo:'senal', sin_compra:true, nombre_whatsapp:'☂️ Hanna'};
  const html = tarjeta(potencial,0);
  t('LUNA potencial: chip y nombre WhatsApp sin alerta de baja ni nombre vacío',
    html.includes('🌱 Potencial · sin compra') && html.includes('☂️ Hanna')
    && html.includes('(nombre de WhatsApp)') && !html.includes('Alerta de baja') && !html.includes('Sin nombre'));
  t('LUNA potencial: prioridad explica que no ha comprado',
    html.includes('🌱 Potencial · no ha comprado')
    && html.includes('Escribió a LUNA pero no tiene compra ni cuenta en Shopify con este teléfono')
    && !html.includes('La clienta le dijo a LUNA que se quiere ir'));
  t('LUNA potencial: escapa el nombre de WhatsApp',
    tarjeta({...potencial,nombre_whatsapp:'<b>Hanna</b>'},0).includes('&lt;b&gt;Hanna&lt;/b&gt;'));
  t('LUNA normal: conserva Alerta de baja', tarjeta({tipo:'senal',nombre:'Clienta'},0).includes('🔔 Alerta de baja'));
  t('LUNA potencial atascada: conserva prioridad urgente',
    API.prioridad({...potencial,motivo:'no_puede_darse_de_baja'}).includes('🔴 Urgente · no puede darse de baja'));
  t('LUNA: el mapeo conserva los campos de potencial',
    SRC.includes('sin_compra:s.sin_compra, nombre_whatsapp:s.nombre_whatsapp'));
}

// 24/11/2026 · caso Olga: se evalúan los helpers y el guardado reales, sin red.
{
  const {destinoGestion, avisoContrato}=new Function(`${linea('const esc=')}\n${extraer('function destinoGestion(')}\n${extraer('function avisoContrato(')}\nreturn {destinoGestion,avisoContrato};`)();
  const activo={contract_id:'146043732347',customer_id:'24938926932347',productos:['Deseo','<Equilibrio>']};
  const caso={contract_id:'143861154171',customer_id:null,estado_contrato:'cancelled',contrato_activo:activo,tipo:'baja'};
  API.set({GALL:[{...caso,contacto:'localizada',resultado:'retenida',tipo_caso:'baja'}]});
  const card=API.gestionadasCards()[0];
  t('Olga: tarjeta conserva estado y contrato activo',card.estado_contrato==='cancelled'&&card.contrato_activo===activo);
  t('Olga: aviso escapa productos y los une',avisoContrato(caso).includes('Deseo + &lt;Equilibrio&gt;'));
  t('Olga: aviso visible en tarjeta y panel',SRC.includes('${avisoContrato(c)}')&&extraer('function reveal(').includes('${avisoContrato(VIS[i])}'));
  t('contrato vigente mantiene su destino',destinoGestion({...caso,estado_contrato:'active'}).contract_id===caso.contract_id);
  const guardarReal=extraer('async function guardar(');
  async function guardarCaso(c, resultado='cancelacion', nota=''){
    let body, confirms=[];
    const nodes={d0:{dataset:{contacto:'localizada',sel:resultado}},msg0:{style:{}},nota0:{value:nota},prox0:{value:''}};
    const document={getElementById:id=>nodes[id]||null,querySelectorAll:()=>[]};
    // La respuesta termina por sesión caducada justo después de capturar el POST.
    const fn=new Function('VIS','document','destinoGestion','fetch','confirm',`
      const CANCELA_APPSTLE=new Set(['cancelacion']); const RES_LABEL={};
      const API_BAJAS='offline', token='', agActual=()=> 'QA';
      const sesionCaducada=()=>true, avisarSesion=()=>{};
      ${guardarReal}; return guardar(0);`);
    await fn([c],document,destinoGestion,async(url,opts)=>{body=JSON.parse(opts.body);return {json:async()=>({ok:true})};},msg=>{confirms.push(msg);return true;});
    return {body,confirms};
  }
  const viva=await guardarCaso(caso);
  t('Olga: POST usa contract_id y customer_id activos',viva.body.contract_id===activo.contract_id&&viva.body.customer_id===activo.customer_id&&!viva.body.solo_registro);
  t('Olga: cancelar la activa sigue pidiendo confirmación',viva.confirms.length===1&&viva.confirms[0].includes('CANCELA AHORA'));
  const compra=await guardarCaso({tipo:'compra',customer_id:'9',contract_id:''},'compra_unica_interesada','Le va bien, enviar enlace');
  t('compra: POST real guarda tipo, clienta y contrato vacío',compra.body.tipo_caso==='compra_unica'&&compra.body.customer_id==='9'&&compra.body.contract_id==='');
  t('compra: registrar no pide confirmar acciones en Appstle',compra.confirms.length===0);
  const sinNota=await guardarCaso({tipo:'compra',customer_id:'9'},'compra_unica_interesada');
  t('compra: guardar real impide POST sin nota',sinNota.body===undefined);
  const sinActiva=await guardarCaso({...caso,contrato_activo:null});
  t('cancelada sin activa: POST solo_registro',sinActiva.body.solo_registro===true&&sinActiva.body.contract_id===caso.contract_id);
  t('cancelada sin activa: no pide confirmar cancelación',sinActiva.confirms.length===0);
  t('cancelada sin activa: aviso explica solo registro',avisoContrato({...caso,contrato_activo:null}).includes('solo se apunta la llamada, no se toca Appstle'));
}

// Agenda COACH: usa los componentes reales y conserva identidad por cita.
{
  t('coach: pestaña y tres grupos con próximos plegados', SRC.includes("coach:{def:'coach'") && SRC.includes("bloque('Hoy'") && SRC.includes("bloque('Pendientes de registrar'") && SRC.includes('<details><summary>Próximos 7 días'));
  t('coach: hora explícita Madrid', SRC.includes("timeZone:'Europe/Madrid'") && SRC.includes('horaCoach(c.inicio)'));
  t('coach: cinco resultados y cancelación real', ['coach_realizada','coach_no_localizada','coach_cancela','coach_reactiva','coach_seguimiento'].every(k=>SRC.includes(k)) && /coach_cancela:\{[^}]*cancela:1/.test(SRC));
  t('coach: registro envía UID y tipo propios', SRC.includes("coach_uid:caso.coach_uid, tipo_caso:caso.tipo==='temprana'?'temprana':caso.tipo==='asesoria'?'asesoria':caso.tipo==='coach'?'coach'"));
  t('coach: historial por cita, sin mezclar retención', SRC.includes("g.coach_uid===caso.coach_uid") && SRC.includes("if(g0.es_test || g0.tipo_caso==='asesoria' || g0.tipo_caso==='coach') continue"));
}
// ── Resultado ─────────────────────────────────────────────────────────
bloque('Histórico completo fuera de la ventana reciente');
const antigua={id:1,contract_id:'138698948987',customer_id:'77',tipo_caso:'baja',resultado:'retenida',created_at:'2026-09-14T10:00:00Z'};
const recientes=Array.from({length:500},(_,i)=>({id:i+10,contract_id:'otro',created_at:'2026-11-24T10:00:00Z'}));
API.set({GALL:recientes,GHIST:[antigua]}); API.rebuildGEST();
t('retenida anterior a las 500 recientes oculta el caso',API.yaSalvada({tipo:'baja',contract_id:antigua.contract_id}));
t('GHIST no amplía GALL',API.recientes()===recientes && API.recientes().length===500 && !API.recientes().includes(antigua));
API.rebuildGEST();
t('rebuildGEST conserva GHIST',API.historial().byC[antigua.contract_id][0]===antigua);
const editada={...antigua,resultado:'no_contesta'};
API.set({GALL:[editada],GHIST:[antigua]}); API.rebuildGEST();
t('GALL prevalece sobre la versión antigua de GHIST',API.historial().byC[antigua.contract_id].length===1 && API.historial().byC[antigua.contract_id][0]===editada);
API.set({GHIST:[antigua,{...antigua,id:2}]}); API.rebuildGEST();
t('empate de fecha ordena por id descendente',API.historial().byC[antigua.contract_id][0].id===2);
t('el historial completo se pide también para alertas, bienvenidas, calidad y compra (caso Carme 02/12)',HTML.includes('const casos=[...LISTA, ...SENALES, ...BIENV, ...CALID, ...TEMPRANAS, ...COMPRA];') && HTML.indexOf('const casos=[...LISTA, ...SENALES') > HTML.indexOf('COMPRA=((com&&com.casos)'));
t('coach: «no localizada» cierra la cita (caso Carme 02/12)',/function coachCerrada\(c\)\{[^\n]*'coach_no_localizada'/.test(HTML));
t('eliminar también retira el id de GHIST',extraer('async function borrarGestion').includes('GHIST=GHIST.filter(g=>String(g.id)!==String(gId))'));


bloque('Asesorías de LUNA');
{
  API.set({seccion:'asesorias',verDe:''});   // «Todas»: aquí se prueba el pintado, no el filtro de dueña
  let gs=[];
  const helpers=['asesoriaUltima','asesoriaTerminal','asesoriaCerrada','asesoriaPendiente','esIncidenciaCaso','incidenciaPendiente','asesoriaCarmePendiente','asesoriaEnSeguimiento'].map(n=>extraer('function '+n)).join('\n');
  let asig=null;
  const a=new Function('histDe','hoyISO','diaCoach','asigDe', "const ASESORIA_DESDE='2026-11-30';"+helpers+';return {asesoriaPendiente,asesoriaCerrada,incidenciaPendiente,asesoriaCarmePendiente,asesoriaEnSeguimiento};')(()=>gs,()=> '2026-12-02',v=>String(v).slice(0,10),()=>asig);
  const carme=a.asesoriaCarmePendiente;
  t('asesoría: Carme excluye incidencias y admite worker antiguo',carme({created_at:'2026-11-30'})&&carme({created_at:'2026-11-30',incidencia:false})&&!carme({created_at:'2026-11-30',incidencia:true}));
  const pintar=new Function('ASES','document','filtrarPorDueno',`let VIS=[]; const ASES_ERROR='',esc=v=>v,histDe=()=>[],hoyISO=()=>'2026-12-02',diaCoach=v=>String(v).slice(0,10),ASESORIA_DESDE='2026-11-30',asigDe=()=>null,tarjeta=(c,i)=>'<card data-i="'+i+'">'+c.why+'</card>'; ${helpers} ${extraer('function pintarAsesorias')}; pintarAsesorias();return VIS;`);
  const el={innerHTML:''},doc={getElementById:()=>el};
  const casos=[{created_at:'2026-12-01',motivo:'Carme'},{created_at:'2026-12-02',motivo:'Entrega',incidencia:true}];
  const vis=pintar(casos,doc,API.filtrarPorDueno);
  t('asesoría: sin bloque Incidencias ni tarjetas de Valentina',el.innerHTML.includes('Por atender · 1')&&!el.innerHTML.includes('Incidencias · Valentina')&&vis.length===1&&vis[0]===casos[0]);
  pintar([casos[0]],doc,API.filtrarPorDueno);
  t('asesoría: sin campo conserva Por atender y oculta bloque vacío',el.innerHTML.includes('Por atender · 1')&&!el.innerHTML.includes('Valentina'));
  t('incidencias: sección propia tras Asesorías',SRC.includes("'otros','asesorias','incidencias','coach'")&&SRC.includes("incidencias:['📦 Incidencias','Pedidos · Valentina y Martina']"));
  const contar=new Function('ASES','asesoriaCarmePendiente','incidenciaPendiente','filtrarPorDueno','const nSec={'+SRC.match(/asesorias: filtrarPorDueno[^\n]+/)[0]+SRC.match(/incidencias: filtrarPorDueno[^\n]+/)[0]+'};return nSec;');
  const n=contar([casos[1]],carme,a.incidenciaPendiente,API.filtrarPorDueno);
  t('incidencias: marca worker cuenta solo en nSec.incidencias',n.asesorias===0&&n.incidencias===1);
  t('asesoría: partes sin incidencias y filtro solo Carme',SRC.includes("seccion==='asesorias' ? [`${nSec.asesorias} por atender`]")&&SRC.includes('VIS=ASES.filter(asesoriaCarmePendiente)'));
  t('incidencias: buscador conserva todas las pendientes',SRC.includes('...ASES.filter(asesoriaPendiente)'));
  const c={created_at:'2026-11-30T10:00:00Z'};
  t('asesoría: corte de arranque incluido',a.asesoriaPendiente(c)&&!a.asesoriaPendiente({created_at:'2026-11-29'}));
  gs=[{resultado:'asesoria_no_localizada',created_at:'2026-12-02'}];
  t('asesoría: no localizada oculta hoy',!a.asesoriaPendiente(c));
  gs[0].created_at='2026-12-01';
  t('asesoría: no localizada reaparece mañana',a.asesoriaPendiente(c));
  gs=[{resultado:'asesoria_seguimiento',created_at:'2026-12-01',proxima_llamada:'2026-12-03'}];
  t('asesoría: seguimiento espera la fecha',!a.asesoriaPendiente(c));
  gs[0].proxima_llamada='2026-12-02';
  t('asesoría: seguimiento reaparece en fecha',a.asesoriaPendiente(c));
  for(const resultado of ['asesoria_resuelta','asesoria_no_procede']){
    gs=[{resultado,created_at:'2026-12-01'}]; t('asesoría terminal '+resultado,!a.asesoriaPendiente(c));
  }
  gs=[{id:1,resultado:'asesoria_a_incidencias',created_at:'2026-12-01'}];
  t('incidencias: derivada pendiente y fuera de Asesorías',a.incidenciaPendiente(c)&&!carme(c));
  gs.push({id:2,resultado:'asesoria_resuelta',created_at:'2026-12-02'});
  t('incidencias: resolución posterior cierra',!a.incidenciaPendiente(c));
  gs.push({id:3,resultado:'asesoria_a_incidencias',created_at:'2026-12-02'});
  t('incidencias: empate por id permite nueva derivación posterior',a.incidenciaPendiente(c));
  gs.push({id:4,resultado:'asesoria_no_procede',created_at:'2026-12-02',es_test:true});
  t('incidencias: gestión de prueba no cierra',a.incidenciaPendiente(c));
  gs.push({id:5,resultado:'asesoria_seguimiento',created_at:'2026-12-02',proxima_llamada:'2026-12-03'});
  t('incidencias: seguimiento futuro se separa de pendientes',!a.incidenciaPendiente(c)&&a.asesoriaEnSeguimiento(c));
  gs.push({id:6,resultado:'asesoria_no_localizada',created_at:'2026-12-02'});
  t('incidencias: no localizada hoy se oculta',!a.incidenciaPendiente(c)&&!a.asesoriaEnSeguimiento(c));
  gs=[{resultado:'asesoria_a_incidencias',created_at:'2026-12-01',es_test:true}];
  t('incidencias: derivación de prueba no cambia la cola',!a.incidenciaPendiente(c)&&carme(c));
  // 10/12/2026 (Valentina): la sección sigue a la dueña.
  gs=[]; asig={agente:'Valentina',asignado_at:'2026-12-01T09:00:00.000Z'};
  t('sección por dueña: asesoría asignada a Valentina va a Incidencias',a.incidenciaPendiente(c)&&!carme(c));
  asig={agente:'Martina',asignado_at:'2026-12-01T09:00:00.000Z'};
  t('sección por dueña: asignada a Martina va a Incidencias',a.incidenciaPendiente(c)&&!carme(c));
  asig={agente:'Carme',asignado_at:'2026-12-01T09:00:00.000Z'};
  t('sección por dueña: incidencia de LUNA asignada a Carme va a Asesorías',carme({...c,incidencia:true})&&!a.incidenciaPendiente({...c,incidencia:true}));
  gs=[{id:1,resultado:'asesoria_a_incidencias',created_at:'2026-11-30 10:00:00'}];
  t('sección por dueña: asignar a Carme DESPUÉS de pasarla a incidencias la devuelve a Asesorías',carme(c)&&!a.incidenciaPendiente(c));
  gs=[{id:1,resultado:'asesoria_a_incidencias',created_at:'2026-12-01 10:00:00'}];
  t('sección por dueña: «Pasada a incidencias» POSTERIOR a la asignación manda',a.incidenciaPendiente(c)&&!carme(c));
  gs=[]; asig={agente:'Ana',asignado_at:'2026-12-01T09:00:00.000Z'};
  t('sección por dueña: otra persona no mueve la tarjeta',carme(c)&&!a.incidenciaPendiente(c));
  asig=null;
  conGestiones([{tipo_caso:'asesoria',asesoria_id:'x',contract_id:'1',resultado:'asesoria_resuelta',created_at:d(0)}]);
  t('asesorías fuera de gestionadasCards',API.gestionadasCards().length===0);
  const renderCard=new Function('esc', `const histDe=()=>[],avisoContrato=()=>'',relojMedico=()=>'',diasEspera=()=>0,prioridad=()=>'',puntosContactos=()=>'',insigniaDueno=()=>'',histInner=()=>'',botonesAsignacion=()=>'',nid=v=>v; ${extraer('function tarjeta')}; return tarjeta;`)(v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
  const evil="<img src=x onerror='alert(1)'>";
  const rendered=renderCard({tipo:'asesoria',nombre:evil,email:evil,phone:evil,why:evil,nota_marta:evil+'nota',motivo:evil,urgencia:evil,fecha:'2026-11-30'},0);
  t('asesoría: tarjeta renderiza texto hostil sin HTML ejecutable',!rendered.includes('<img')&&rendered.includes('&lt;img')&&!rendered.includes("llamar('<"));
  const pintarInc=new Function('ASES','document','histDe','tarjeta','filtrarPorDueno',`let VIS=[]; const ASES_ERROR='',esc=v=>v,hoyISO=()=>'2026-12-02',diaCoach=v=>String(v).slice(0,10),fechaCorta=v=>v,ASESORIA_DESDE='2026-11-30',asigDe=()=>null; ${helpers} ${extraer('function pintarIncidencias')}; pintarIncidencias(); return VIS;`);
  const derivada={...c,tipo:'asesoria',motivo:'Entrega',nombre:'Clienta'},enSeguimiento={...derivada,incidencia:true};
  const historial=caso=>caso===enSeguimiento ? [{resultado:'asesoria_seguimiento',created_at:'2026-12-02',proxima_llamada:'2026-12-03'}] : [{resultado:'asesoria_a_incidencias',created_at:'2026-12-01',agente:'Carme',nota:evil}];
  API.set({seccion:'incidencias',verDe:''});
  const vi=pintarInc([derivada,enSeguimiento],doc,historial,(caso,i)=>'<div data-i="'+i+'">'+renderCard(caso,i)+'</div>',API.filtrarPorDueno);
  t('incidencias: pinta pendientes y seguimiento con índices coherentes',vi[0]===derivada&&vi[1]===enSeguimiento&&el.innerHTML.includes('Por atender · 1')&&el.innerHTML.includes('En seguimiento · 1')&&el.innerHTML.includes('data-i="1"'));
  t('incidencias: tarjeta muestra origen y nota escapada',el.innerHTML.includes('Incidencia de pedido · Entrega · la pasó Carme el 2026-12-01')&&el.innerHTML.includes('&lt;img')&&!el.innerHTML.includes('<img'));
  t('incidencias: cuatro resultados sin volver a derivar',extraer('function paso2').includes("codigos=seccion==='incidencias' ? ['asesoria_resuelta','asesoria_no_localizada','asesoria_seguimiento','asesoria_no_procede'] : ['asesoria_resuelta','asesoria_no_localizada','asesoria_seguimiento','asesoria_a_incidencias','asesoria_no_procede']"));
  t('asesoría: campos LUNA escapados',SRC.includes('esc(c.nota_marta)')&&SRC.includes('esc(c.urgencia)')&&SRC.includes('esc(c.why)')&&SRC.includes('esc(c.email)')&&SRC.includes('esc(c.phone)'));
  t('asesoría: fallo de carga aislado y anteriores plegadas',SRC.includes('ASES_ERROR')&&SRC.includes('<details><summary>Anteriores (llegaron por email)'));
}

bloque('REFRESCO AL VOLVER — sin perder trabajo');
{
  let ahora=100000, abierto=false, campos=[], foco=null, peticiones=0, salir=0;
  const list={innerHTML:'lista visible'};
  const doc={visibilityState:'visible', get activeElement(){return foco;},
    querySelector:()=>abierto?{}:null, querySelectorAll:()=>campos,
    getElementById:()=>list};
  const win={fetch:()=>{peticiones++; return new Promise(()=>{});}};
  const montar=new Function('document','window','Date','logout', `
    let cargando=false, ultimaCargaTerminada=1, token='sesion';
    const API_BAJAS='', API_TODAY='', API_TOQUES='', METRICS_TOKEN='';
    ${extraer('function trabajoEnCurso')}
    ${extraer('function refrescarAlVolver')}
    ${extraer('async function cargar(')}
    return {cargar, volver:refrescarAlVolver, ocupado:trabajoEnCurso,
      ultima(v){ultimaCargaTerminada=v;}, estado(){return {cargando,ultimaCargaTerminada};}};
  `);
  const a=montar(doc,win,{now:()=>ahora},()=>{salir++;});
  t('refresco: listeners de visibilitychange y focus reales',
    SRC.includes("document.addEventListener('visibilitychange', refrescarAlVolver)")&&SRC.includes("window.addEventListener('focus', refrescarAlVolver)"));
  a.ultima(40001); a.volver();
  t('refresco: no carga antes de 60 segundos',peticiones===0);
  a.ultima(40000); abierto=true; a.volver();
  t('refresco: formulario Registrar/Editar abierto aplaza',peticiones===0&&extraer('function reveal').includes('d.hidden=false')&&extraer('function abrirEdit').includes('d.hidden=false'));
  abierto=false; campos=[{id:'nota0',value:'nota sin guardar'}]; a.volver();
  t('refresco: texto sin guardar aplaza sin foco',peticiones===0);
  campos=[]; foco={matches:()=>true}; a.volver();
  t('refresco: campo editable enfocado aplaza',peticiones===0);
  foco=null; doc.visibilityState='hidden'; a.volver();
  t('refresco: focus con pestaña oculta no carga',peticiones===0);
  doc.visibilityState='visible';
  a.volver();
  t('refresco: al cumplir exactamente 60 segundos inicia cargar',peticiones===11&&a.estado().cargando);
  await a.cargar(); a.volver();
  t('refresco: nunca dos cargas simultáneas',peticiones===11);
  // Rechazo real de red en el Promise.all de la función extraída.
  win.fetch=()=>Promise.reject(new Error('sin red'));
  // La carga anterior mantiene sus once respuestas pendientes.
  // Otro sandbox permite probar el fallo completo sin alterar la guarda anterior.
  const b=montar(doc,win,{now:()=>ahora},()=>{salir++;});
  await b.cargar(true);
  t('refresco: fallo de red conserva #list',list.innerHTML==='lista visible');
  t('refresco: fallo libera guarda y fecha la carga terminada',!b.estado().cargando&&b.estado().ultimaCargaTerminada===ahora);
  win.fetch=async()=>({status:401});
  await b.cargar(true);
  t('refresco: 401 mantiene logout y conserva lista',salir>0&&list.innerHTML==='lista visible');
  win.fetch=()=>Promise.reject(new Error('sin red'));
  await b.cargar();
  t('refresco: carga manual mantiene aviso de error',list.innerHTML.includes('No se pudo cargar. Recarga la página.'));
}

bloque('BAJAS TEMPRANAS — cuidado después de cancelar');
{
  const caso={tipo:'temprana',temprana:true,customer_id:'77',contract_id:'1',fecha:d(5)};
  for(const resultado of ['temprana_hablado','temprana_vuelve','temprana_no_quiere']){
    conGestiones([{tipo_caso:'temprana',resultado,created_at:d(1),customer_id:'77'}]);
    t('tempranas: cierra '+resultado,API.tempranaCerrada(caso));
    t('tempranas: resultado terminal sin cancelación '+resultado,API.TERMINAL.has(resultado)&&!API.CATALOGO[resultado].cancela&&!API.CATALOGO[resultado].win);
  }
  conGestiones([{tipo_caso:'temprana',resultado:'temprana_no_contesta',contacto:'no_localizada',created_at:d(1),proxima_llamada:d(-1)}]);
  t('tempranas: primer intento espera fecha segunda',API.tempranaCerrada(caso));
  conGestiones([{tipo_caso:'temprana',resultado:'temprana_no_contesta',contacto:'no_localizada',created_at:d(1),proxima_llamada:d(0)}]);
  t('tempranas: segundo intento disponible en la fecha',!API.tempranaCerrada(caso));
  conGestiones([1,2].map(n=>({tipo_caso:'temprana',resultado:'temprana_no_contesta',contacto:'no_localizada',created_at:d(n)})));
  t('tempranas: dos intentos cierran',API.tempranaCerrada(caso));
  conGestiones([{tipo_caso:'temprana',resultado:'temprana_hablado',created_at:d(7)},{tipo_caso:'temprana',resultado:'temprana_hablado',created_at:d(1),es_test:1}]);
  t('tempranas: ignora anteriores y test',!API.tempranaCerrada(caso));
  conGestiones([{tipo_caso:'temprana',resultado:'temprana_vuelve',created_at:d(1)},{tipo_caso:'baja',resultado:'retenida',created_at:d(2)}]);
  t('tempranas: no deshace retención previa',API.yaSalvada({...CASO,tipo:'baja'}));
  t('tempranas: historial conserva tipo propio ante retención antigua',API.gestionadasCards()[0].tipo==='temprana');
  t('tempranas: sin reparto',API.botonesAsignacion(caso)==='');
  const puntos=new Function(extraer('function puntosContactos(')+';return puntosContactos;')();
  t('tempranas: sin pauta de cuatro',puntos(caso)==='');
  let resHTML='';
  const editor={dataset:{},querySelectorAll:()=>[]};
  const panel={set innerHTML(v){resHTML=v;}};
  const paso=new Function('VIS','document','CATALOGO',`
    const hoyISO=()=> '${d(0)}',diaSiguienteHabil=()=> '${d(-1)}',esc=v=>String(v);
    ${linea('const CANCELA_APPSTLE=')}
    ${extraer('function paso2(')};return paso2;`)([caso],{getElementById:id=>id==='d0'?editor:panel},API.CATALOGO);
  paso(0,'localizada');
  t('tempranas: panel solo ofrece tres resultados localizados',resHTML.includes('temprana_hablado')&&resHTML.includes('temprana_vuelve')&&resHTML.includes('temprana_no_quiere')&&!resHTML.includes('temprana_no_contesta')&&!resHTML.includes("'retenida'"));
  paso(0,'no_localizada');
  t('tempranas: no localizada solo ofrece no contesta y propone segunda fecha',resHTML.includes('temprana_no_contesta')&&!resHTML.includes('temprana_hablado')&&resHTML.includes('📅 2ª llamada')&&resHTML.includes(d(-1)));

  const ficha=new Function('esc','fechaCorta','labelMotivo',extraer('function fichaTemprana(')+';return fichaTemprana;')(v=>String(v).replaceAll('<','&lt;'),v=>v,v=>v);
  const comentario='Mi comentario completo '.repeat(20)+'<fin>';
  const html=ficha({...caso,motivoTxt:'Precio',submotivo:'Lo explica',comentario,pedidos:2,productos:['Deseo'],no_contactar_sin_comprobar:true});
  t('tempranas: motivo grande y visible',html.includes('MOTIVO DE BAJA')&&html.includes('font-size:18px')&&html.includes('Precio'));
  t('tempranas: submotivo y comentario íntegro escapados',html.includes('Lo explica')&&html.includes(comentario.replaceAll('<','&lt;')));
  t('tempranas: aviso sin teléfono y guion sin venta',html.includes('Sin teléfono: no se ha podido mirar si pidió no ser contactada.')&&html.includes('Ya se dio de baja. Llamas para cuidarla:'));
  t('tempranas: chip, contador y pestaña visible aunque solo queden tempranas',SRC.includes("['tempranas','🌱 Bajas tempranas']")&&SRC.includes('tempranas:tempranas.length')&&/otros: [^\n]+\+ tempranas\.length/.test(SRC));
  t('tempranas: carga aislada',/api\/dashboard\/tempranas[^\n]+\.catch\(/.test(SRC));
  t('tempranas: buscador, historial completo y contacto Shopify',SRC.includes('...CALID, ...TEMPRANAS, ...COMPRA')&&!extraer('async function enriquecerTelefonos').includes('...TEMPRANAS'));
  t('tempranas: Copiar encuesta usa el historial compartido',SRC.includes("histDe(c).some(g=>g.contacto==='localizada')")&&SRC.includes('encuestaUI(${i})'));
  const guardar=extraer('async function guardar(');
  async function guardarTemprana(resultado,nota='',prox=''){
    let body;
    const contacto=resultado==='temprana_no_contesta'?'no_localizada':'localizada';
    const nodos={d0:{dataset:{contacto,sel:resultado}},msg0:{style:{}},nota0:{value:nota},prox0:{value:prox}};
    const fn=new Function('VIS','document','fetch',`
      const hoyISO=()=> '${d(0)}', destinoGestion=c=>({...c,solo_registro:true});
      const CANCELA_APPSTLE=new Set(), API_BAJAS='',token='',agActual=()=> 'QA';
      const sesionCaducada=()=>true,avisarSesion=()=>{};
      ${guardar};return guardar(0);`);
    await fn([caso],{getElementById:id=>nodos[id],querySelectorAll:()=>[]},async(u,o)=>{body=JSON.parse(o.body);return {json:async()=>({ok:true})};});
    return body;
  }
  t('tempranas: nota obligatoria si hablaron',!await guardarTemprana('temprana_hablado')&&!await guardarTemprana('temprana_vuelve'));
  t('tempranas: no quiere no exige nota',(await guardarTemprana('temprana_no_quiere')).contacto==='localizada');
  t('tempranas: no contesta exige fecha futura',!await guardarTemprana('temprana_no_contesta')&&!await guardarTemprana('temprana_no_contesta','',d(0)));
  for(const resultado of ['temprana_hablado','temprana_vuelve','temprana_no_quiere','temprana_no_contesta']){
    const b=await guardarTemprana(resultado,'Nos contó qué pasó',d(-1));
    t('tempranas: POST correcto '+resultado,b?.tipo_caso==='temprana'&&b.resultado===resultado&&b.contacto===(resultado==='temprana_no_contesta'?'no_localizada':'localizada'));
  }
}

// Encuestas: ejecutar el formulario real con tarjetas y controles simulados.
{
 const inferir=new Function(extraer('function tipoEncuesta(')+';return tipoEncuesta;')();
 const casos=[
  [null,''],[{},''],[{tipo:'compra',n_pedidos:12},'nueva'],[{tipo:'bienvenida',n_pedidos:6},'nueva'],
  [{esCompra:true},'nueva'],[{esBienvenida:true},'nueva'],
  [{pedidos:1},'nueva'],[{pedidos:2},'nueva'],[{pedidos:3},'experiencia'],
  [{n_pedidos:'2'},'nueva'],[{n_pedidos:8},'experiencia'],[{previos:3},''],
  [{pedidos:0},''],[{pedidos:null},''],[{pedidos:''},''],[{pedidos:-1},''],[{pedidos:1.5},''],[{pedidos:true},'']
 ];
 for(const [c,esperado] of casos) t('encuesta: preselección '+JSON.stringify(c),inferir(c)===esperado);
 const ejecutar=new Function('VIS','document','fetch','navigator',`
  const yo=()=>({nombre:'Carme',email:''}),nid=x=>x||'',API_ATC='',token='local';
  ${linea('const MENSAJE_ENCUESTA=')}
  ${linea('const MENSAJES_ENCUESTA=')}
  ${extraer('function tipoEncuesta(')}
  ${extraer('function encuestaUI(')}
  return encuestaUI;`);
 for(const tarjeta of [null,{pedidos:1},{pedidos:4},{tipo:'compra',n_pedidos:10}]){
  let enviado;
  const boton={},nodos={encuestaPanel:{showModal(){}},encuestaForm:{},encuestaEstado:{},encuestaTexto:{}};
  const ui=ejecutar([tarjeta],{getElementById:id=>nodos[id]},async(u,o)=>{enviado=JSON.parse(o.body);return {ok:true,json:async()=>({url:'https://ejemplo.test'})};},{clipboard:{writeText:async()=>{}}});
  ui(tarjeta===null?null:0);
  const html=nodos.encuestaPanel.innerHTML;
  t('encuesta: selector obligatorio '+JSON.stringify(tarjeta),/name="tipo" required/.test(html));
  const seleccionado=html.match(/value="(nueva|experiencia)" selected/);
  t('encuesta: formulario preseleccionado '+JSON.stringify(tarjeta),(seleccionado?.[1]||'')===inferir(tarjeta));
  for(const tipo of ['', 'nueva','experiencia']){
   enviado=null;
   await nodos.encuestaForm.onsubmit({preventDefault(){},currentTarget:{querySelector:()=>boton,elements:{persona:{value:'carme'},canal:{value:'email'},tipo:{value:tipo}}}});
   t('encuesta: elección obligatoria y modificable '+JSON.stringify(tarjeta)+' '+tipo,tipo?enviado?.tipo===tipo:enviado===null);
  }
 }
}

// Textos aprobados: cada tipo y canal usa su mensaje; NULL conserva el anterior.
{
 const mensajes=new Function(`${linea('const MENSAJE_ENCUESTA=')}
${linea('const MENSAJES_ENCUESTA=')}
return {antigua:MENSAJE_ENCUESTA,...MENSAJES_ENCUESTA};`)();
 t('encuesta: texto antiguo intacto',mensajes.antigua==='Hola, soy {firma}, de DOMMA. {gracias}. ¿Te he ayudado? Contéstame del 1 al 5 aquí, es un clic: {enlace}');
 t('encuesta: texto nueva aprobado',mensajes.nueva==='Hola, soy {firma}, de DOMMA. {gracias}. Me gustaría saber si te he ayudado con tus dudas. Es una sola pregunta: {enlace}');
 t('encuesta: texto experiencia aprobado',mensajes.experiencia==='Hola, soy {firma}, de DOMMA. Gracias por confiar en nosotras todo este tiempo. Me gustaría saber cómo te has sentido. Contéstame aquí, es un minuto: {enlace}');
 const ejecutar=new Function('document','fetch','navigator',`
  const VIS=[],yo=()=>({nombre:'Carme',email:''}),nid=x=>x||'',API_ATC='',token='local';
  ${linea('const MENSAJE_ENCUESTA=')}
  ${linea('const MENSAJES_ENCUESTA=')}
  ${extraer('function tipoEncuesta(')}
  ${extraer('function encuestaUI(')}
  return encuestaUI;`);
 for(const tipo of ['nueva','experiencia']) for(const canal of ['email','whatsapp','llamada']){
  let copiado;
  const nodos={encuestaPanel:{showModal(){}},encuestaForm:{},encuestaEstado:{},encuestaTexto:{}};
  const ui=ejecutar({getElementById:id=>nodos[id]},async()=>({ok:true,json:async()=>({url:'https://ejemplo.test'})}),{clipboard:{writeText:async texto=>{copiado=texto;}}});
  ui();
  await nodos.encuestaForm.onsubmit({preventDefault(){},currentTarget:{querySelector:()=>({}),elements:{persona:{value:'carme'},canal:{value:canal},tipo:{value:tipo}}}});
  const esperado=mensajes[tipo].replace('{firma}','Marta').replace('{gracias}',canal==='email'?'Gracias por escribirnos':'Gracias por hablar conmigo').replace('{enlace}','https://ejemplo.test');
  t('encuesta: mensaje copiado y visible '+tipo+' '+canal,copiado===esperado&&nodos.encuestaTexto.value===esperado&&!nodos.encuestaTexto.hidden);
 }
}

console.log(`\n${ok} OK · ${ko} KO${PROD ? '' : '   (añade --prod para el humo contra producción)'}`);
process.exit(ko ? 1 : 0);
