#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const excluded=new Set(['objetivos','backup','_nuevo_overview','datos_nuevos','GESTORSUBS','opina']);
const pages=['index.html',...fs.readdirSync(root,{withFileTypes:true})
  .filter(e=>e.isDirectory()&&!excluded.has(e.name)&&fs.existsSync(path.join(root,e.name,'index.html')))
  .map(e=>`${e.name}/index.html`).sort()];
const hub=fs.readFileSync(path.join(root,'hub.css'),'utf8');
let ok=0;
for(const page of pages){
  const html=fs.readFileSync(path.join(root,page),'utf8');
  const links=html.match(/<link\b[^>]*>/gi)||[];
  assert(links.some(link=>/\brel=["']stylesheet["']/.test(link)&&/\bhref=["']\/hub\.css["']/.test(link)),`${page}: falta /hub.css`);
  if(page!=='index.html')assert.match(html,/<header\b[^>]*\bclass=["'][^"']*\bhub-hero\b[^"']*["']/i,`${page}: falta header.hub-hero`);
  if(page!=='index.html'){
    const headers=[...html.matchAll(/<header\b[^>]*class=["'][^"']*\bhub-hero\b[^"']*["'][^>]*>([\s\S]*?)<\/header>/gi)];
    assert.equal(headers.length,1,`${page}: una sola cabecera`);
    const content=headers[0][1],children=[],stack=[];
    for(const token of content.matchAll(/<\/?([a-z][\w-]*)\b[^>]*>/gi)){
      const tag=token[1].toLowerCase();
      if(token[0].startsWith('</')){assert.equal(stack.pop(),tag,`${page}: etiquetas equilibradas`);continue;}
      if(!stack.length)children.push({tag,html:token[0]});
      if(!/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag))stack.push(tag);
    }
    assert.equal(stack.length,0,`${page}: cabecera equilibrada`);
    assert.deepEqual(children.map(c=>c.tag),['h1','p'],`${page}: exactamente h1 y p`);
    assert.match(children[1].html,/class=["'][^"']*\bhub-hero-sub\b[^"']*["']/,`${page}: subtítulo común`);
    assert.doesNotMatch(content,/<(?:img|button|a)\b|\p{Extended_Pictographic}|&#(?:x(?:1f[0-9a-f]+|2[67][0-9a-f]{2})|1[12][0-9]{4});/iu,`${page}: sin imágenes, botones, enlaces ni emoji`);
    const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
    assert.equal((markup.match(/<h1\b/gi)||[]).length,1,`${page}: un solo h1`);
  }
  assert.doesNotMatch(html,/font-weight\s*:\s*[678]00\b/,`${page}: peso fuera de marca`);
  const css=(html.match(/<style\b[^>]*>[\s\S]*?<\/style>/gi)||[]).join('\n');
  assert(!css.includes('-apple-system'),`${page}: fuente de sistema`);
  const definitions=new Set([...`${html}\n${hub}`.matchAll(/(--[\w-]+)\s*:/g)].map(m=>m[1]));
  for(const [,token] of html.matchAll(/var\(\s*(--[\w-]+)/g))assert(definitions.has(token),`${page}: ${token} sin definir`);
  console.log(`  ✅ ${page}: enlace, cabecera, tipografía, y variables`);ok++;
}
assert.match(hub,/\.hub-hero\{[^}]*width:100%;max-width:none;[^}]*background:var\(--domma-blue\)/);
assert.match(hub,/--domma-blue:#1C296A/);
console.log(`\n${ok} OK · 0 KO (auditoría estática; no verifica geometría en navegador)`);
